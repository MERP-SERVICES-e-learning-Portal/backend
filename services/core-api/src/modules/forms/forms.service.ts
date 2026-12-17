import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EmailCategory, FormSubmissionStatus, FormType, Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface FormFieldDef {
  id: string;
  label: string;
  type: 'text' | 'email' | 'phone' | 'textarea' | 'select' | 'date' | 'checkbox';
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

@Injectable()
export class FormsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  validateAnswers(fields: FormFieldDef[], answers: Record<string, unknown>): void {
    for (const field of fields) {
      if (!field.required) continue;
      const val = answers[field.id];
      if (
        val === undefined ||
        val === null ||
        (typeof val === 'string' && val.trim().length === 0)
      ) {
        throw new BadRequestException(`Field "${field.label}" is required`);
      }
    }
  }

  async createForm(
    organizationId: string,
    dto: {
      title: string;
      slug?: string;
      type?: FormType;
      description?: string;
      fields: FormFieldDef[];
      isPublished?: boolean;
      eventDate?: string;
      capacity?: number;
    },
  ) {
    const baseSlug = (dto.slug || dto.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48);
    const slug = `${baseSlug || 'form'}-${randomBytes(3).toString('hex')}`;

    return this.prisma.registrationForm.create({
      data: {
        organizationId,
        title: dto.title,
        slug,
        type: dto.type ?? FormType.EVENT,
        description: dto.description,
        fieldsJson: dto.fields as unknown as Prisma.InputJsonValue,
        isPublished: dto.isPublished ?? false,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        capacity: dto.capacity ?? null,
      },
      include: { _count: { select: { submissions: true } } },
    });
  }

  async listForms(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.registrationForm.findMany({
        where,
        include: { _count: { select: { submissions: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.registrationForm.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async togglePublish(organizationId: string, formId: string, isPublished: boolean) {
    const existing = await this.prisma.registrationForm.findFirst({
      where: { id: formId, organizationId },
    });
    if (!existing) throw new NotFoundException('Form not found');
    return this.prisma.registrationForm.update({
      where: { id: formId },
      data: { isPublished },
    });
  }

  async deleteForm(organizationId: string, formId: string) {
    const existing = await this.prisma.registrationForm.findFirst({
      where: { id: formId, organizationId },
    });
    if (!existing) throw new NotFoundException('Form not found');
    await this.prisma.registrationForm.delete({ where: { id: formId } });
    return { deleted: true };
  }

  async listSubmissions(organizationId: string, formId: string, page = 1, limit = 25) {
    const form = await this.prisma.registrationForm.findFirst({
      where: { id: formId, organizationId },
    });
    if (!form) throw new NotFoundException('Form not found');

    const skip = (page - 1) * limit;
    const where = { formId };
    const [items, total] = await Promise.all([
      this.prisma.formSubmission.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.formSubmission.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async decideSubmission(
    organizationId: string,
    submissionId: string,
    status: FormSubmissionStatus,
  ) {
    const sub = await this.prisma.formSubmission.findFirst({
      where: { id: submissionId, form: { organizationId } },
    });
    if (!sub) throw new NotFoundException('Submission not found');
    return this.prisma.formSubmission.update({
      where: { id: submissionId },
      data: { status },
    });
  }

  async getPublicForm(slug: string) {
    const form = await this.prisma.registrationForm.findUnique({
      where: { slug },
      include: {
        organization: { select: { name: true } },
        _count: { select: { submissions: true } },
      },
    });
    if (!form || !form.isPublished) {
      throw new NotFoundException('Published form not found');
    }
    return form;
  }

  async submitPublicForm(
    slug: string,
    dto: { submitterName: string; submitterEmail: string; answers: Record<string, unknown> },
  ) {
    const form = await this.getPublicForm(slug);
    const normalizedEmail = dto.submitterEmail.trim().toLowerCase();
    const fields = Array.isArray(form.fieldsJson) ? (form.fieldsJson as unknown as FormFieldDef[]) : [];
    this.validateAnswers(fields, dto.answers);

    const submission = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.formSubmission.findFirst({
        where: { formId: form.id, submitterEmail: normalizedEmail },
      });
      if (existing) {
        throw new ConflictException('A registration with this email has already been submitted');
      }
      if (form.capacity) {
        const count = await tx.formSubmission.count({ where: { formId: form.id } });
        if (count >= form.capacity) {
          throw new BadRequestException('This event registration form has reached full capacity');
        }
      }
      return tx.formSubmission.create({
        data: {
          formId: form.id,
          submitterName: dto.submitterName.trim(),
          submitterEmail: normalizedEmail,
          answersJson: dto.answers as Prisma.InputJsonValue,
        },
      });
    });

    const safeName = escapeHtml(submission.submitterName);
    const safeTitle = escapeHtml(form.title);
    await this.mail
      .enqueueEmail({
        organizationId: form.organizationId,
        toEmail: submission.submitterEmail,
        category: EmailCategory.EVENT_CONFIRMATION,
        templateKey: `form.confirmation.${form.slug}`,
        subject: `Registration confirmed: ${form.title}`,
        html: `<p>Hi ${safeName},</p><p>Your submission for <strong>${safeTitle}</strong> has been received.</p>`,
        text: `Hi ${submission.submitterName}, your submission for ${form.title} has been received.`,
      })
      .catch(() => undefined);

    return submission;
  }
}
