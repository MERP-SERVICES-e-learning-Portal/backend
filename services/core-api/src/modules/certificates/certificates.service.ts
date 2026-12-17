import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { StorageZone } from '@prisma/client';
import { createHash } from 'crypto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { CertificatePdfService } from './certificate-pdf.service';

@Injectable()
export class CertificatesService {
  private readonly logger = new Logger(CertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    private readonly pdfService: CertificatePdfService,
    private readonly redis: RedisService,
    private readonly mail: MailService,
  ) {}

  async issueForEnrollment(enrollmentId: string) {
    const existing = await this.prisma.certificate.findUnique({ where: { enrollmentId } });
    if (existing) return existing;

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        user: true,
        course: { include: { organization: true } },
      },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');

    const issuedAt = new Date();
    const verificationHash = createHash('sha256')
      .update(`${enrollment.id}:${enrollment.userId}:${enrollment.courseId}:${issuedAt.getTime()}`)
      .digest('hex');

    const pdfS3Key = `certificates/${enrollment.course.organizationId}/${verificationHash}.pdf`;

    try {
      const pdfBuffer = await this.pdfService.renderCertificatePdf({
        learnerName: enrollment.user.fullName,
        courseTitle: enrollment.course.title,
        organizationName: enrollment.course.organization.name,
        verificationHash,
        issuedAt,
      });

      await this.s3.uploadBuffer({
        organizationId: enrollment.course.organizationId,
        ownerUserId: enrollment.userId,
        zone: StorageZone.CERTIFICATES,
        objectKey: pdfS3Key,
        buffer: pdfBuffer,
        mimeType: 'application/pdf',
      });
    } catch (err) {
      this.logger.warn(`S3 PDF upload skipped/failed for ${verificationHash}: ${String(err)}`);
    }

    const cert = await this.prisma.certificate.create({
      data: {
        enrollmentId,
        verificationHash,
        pdfS3Key,
        issuedAt,
      },
    });

    await this.mail.sendCertificateEmail(
      enrollment.user.email,
      enrollment.user.fullName,
      enrollment.course.title,
      verificationHash,
      enrollment.course.organizationId,
      enrollment.userId,
      enrollmentId,
    );

    return cert;
  }

  async verifyByHash(hash: string) {
    return this.redis.getOrSetJson(`cache:cert:verify:${hash}`, 300, async () => {
      const cert = await this.prisma.certificate.findUnique({
        where: { verificationHash: hash },
        include: {
          enrollment: {
            include: {
              user: { select: { fullName: true, email: true } },
              course: { select: { title: true, slug: true } },
            },
          },
        },
      });
      if (!cert) throw new NotFoundException('Certificate not found or invalid hash');
      return {
        valid: true,
        verificationHash: cert.verificationHash,
        issuedAt: cert.issuedAt,
        learner: cert.enrollment.user.fullName,
        course: cert.enrollment.course.title,
      };
    });
  }
}
