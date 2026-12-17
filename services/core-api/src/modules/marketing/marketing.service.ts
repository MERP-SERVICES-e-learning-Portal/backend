import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CampaignStatus, DocumentIngestionStatus, EmailCategory, EnrollmentStatus } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { DocumentParserService } from './document-parser.service';

@Injectable()
export class MarketingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    private readonly parser: DocumentParserService,
    private readonly mail: MailService,
  ) {}

  async ingestStorageDocument(organizationId: string, storageObjectId: string) {
    const doc = await this.prisma.storageObject.findFirst({
      where: { id: storageObjectId, organizationId },
    });
    if (!doc) throw new NotFoundException('Storage document not found');

    const fileName = doc.displayName || doc.objectKey.split('/').pop() || 'document';
    const job = await this.prisma.documentIngestionJob.create({
      data: {
        organizationId,
        storageObjectId: doc.id,
        fileName,
        mimeType: doc.mimeType,
        status: DocumentIngestionStatus.PENDING,
      },
    });

    try {
      const buf = await this.s3.getObjectBuffer(doc.objectKey);
      const parsed = await this.parser.parseBuffer(buf, fileName, doc.mimeType);

      return this.prisma.documentIngestionJob.update({
        where: { id: job.id },
        data: {
          status: DocumentIngestionStatus.COMPLETED,
          extractedEmails: parsed.emails,
          extractedCount: parsed.emails.length,
          previewText: parsed.text,
          completedAt: new Date(),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.prisma.documentIngestionJob.update({
        where: { id: job.id },
        data: {
          status: DocumentIngestionStatus.FAILED,
          errorMessage: msg,
          completedAt: new Date(),
        },
      });
    }
  }

  async listIngestions(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.documentIngestionJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.documentIngestionJob.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async createCampaign(
    organizationId: string,
    userId: string,
    dto: {
      title: string;
      subject: string;
      bodyHtml: string;
      bodyText?: string;
      audienceType: 'ALL_STUDENTS' | 'AT_RISK_LEARNERS' | 'COURSE_ENROLLED' | 'INGESTED_DOCUMENT';
      audienceConfigJson?: Record<string, unknown>;
    },
  ) {
    const textFallback = dto.bodyText?.trim() || dto.bodyHtml.replace(/<[^>]+>/g, ' ').trim();
    return this.prisma.emailCampaign.create({
      data: {
        organizationId,
        createdByUserId: userId,
        title: dto.title,
        subject: dto.subject,
        bodyHtml: dto.bodyHtml,
        bodyText: textFallback,
        audienceType: dto.audienceType,
        audienceConfigJson: (dto.audienceConfigJson ?? {}) as never,
      },
    });
  }

  async listCampaigns(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.emailCampaign.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.emailCampaign.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async sendCampaign(organizationId: string, campaignId: string) {
    const campaign = await this.prisma.emailCampaign.findFirst({
      where: { id: campaignId, organizationId },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status === CampaignStatus.SENDING) {
      throw new BadRequestException('Campaign is already sending');
    }

    const recipients = await this.resolveAudience(
      organizationId,
      campaign.audienceType,
      (campaign.audienceConfigJson as Record<string, unknown>) || {},
    );
    if (recipients.length === 0) {
      throw new BadRequestException('No matching recipients found for selected audience');
    }

    await this.prisma.emailCampaign.update({
      where: { id: campaign.id },
      data: { status: CampaignStatus.SENDING, totalRecipients: recipients.length },
    });

    let sentCount = 0;
    let failedCount = 0;
    for (const r of recipients) {
      try {
        const personalizedHtml = campaign.bodyHtml.replaceAll('{{name}}', r.name || 'Learner');
        const personalizedText = campaign.bodyText.replaceAll('{{name}}', r.name || 'Learner');
        await this.mail.enqueueEmail({
          organizationId,
          userId: r.userId,
          toEmail: r.email,
          category: EmailCategory.MARKETING_CAMPAIGN,
          templateKey: `campaign.${campaign.id.slice(0, 8)}`,
          subject: campaign.subject,
          html: personalizedHtml,
          text: personalizedText,
        });
        sentCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    return this.prisma.emailCampaign.update({
      where: { id: campaign.id },
      data: {
        status: failedCount === recipients.length ? CampaignStatus.FAILED : CampaignStatus.SENT,
        sentCount,
        failedCount,
        sentAt: new Date(),
      },
    });
  }

  private async resolveAudience(
    organizationId: string,
    audienceType: string,
    config: Record<string, unknown>,
  ): Promise<Array<{ email: string; name?: string; userId?: string }>> {
    if (audienceType === 'INGESTED_DOCUMENT') {
      const jobId = typeof config.ingestionJobId === 'string' ? config.ingestionJobId : '';
      const job = await this.prisma.documentIngestionJob.findFirst({
        where: { id: jobId, organizationId, status: DocumentIngestionStatus.COMPLETED },
      });
      if (!job) return [];
      return job.extractedEmails.map((email) => ({ email }));
    }

    if (audienceType === 'AT_RISK_LEARNERS') {
      const enrollments = await this.prisma.enrollment.findMany({
        where: {
          course: { organizationId },
          status: { in: [EnrollmentStatus.ENROLLED, EnrollmentStatus.IN_PROGRESS] },
          engagementRisk: { not: 'HEALTHY' },
        },
        include: { user: { select: { id: true, email: true, fullName: true } } },
        take: 1000,
      });
      const map = new Map<string, { email: string; name: string; userId: string }>();
      for (const e of enrollments) {
        map.set(e.user.email, { email: e.user.email, name: e.user.fullName, userId: e.user.id });
      }
      return Array.from(map.values());
    }

    if (audienceType === 'COURSE_ENROLLED' && typeof config.courseId === 'string') {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { courseId: config.courseId, course: { organizationId } },
        include: { user: { select: { id: true, email: true, fullName: true } } },
        take: 2000,
      });
      return enrollments.map((e) => ({
        email: e.user.email,
        name: e.user.fullName,
        userId: e.user.id,
      }));
    }

    const users = await this.prisma.user.findMany({
      where: { organizationId, role: 'STUDENT', isActive: true },
      select: { id: true, email: true, fullName: true },
      take: 2000,
    });
    return users.map((u) => ({ email: u.email, name: u.fullName, userId: u.id }));
  }
}
