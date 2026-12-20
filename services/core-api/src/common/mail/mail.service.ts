import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EmailCategory, EmailStatus } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUE_NAMES, RedisService } from '../redis/redis.service';
import { renderCertificateTemplate, renderOtpTemplate } from './mail-templates';

export interface MailJobPayload {
  logId: string;
  toEmail: string;
  category: EmailCategory;
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly fromAddress: string;
  private readonly smtpHost: string;
  private readonly smtpPort: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    this.fromAddress = process.env.SMTP_FROM || 'MERP Academy <no-reply@merp.academy>';
    this.smtpHost = process.env.SMTP_HOST || 'localhost';
    this.smtpPort = Number(process.env.SMTP_PORT || 1025);
    const secure = process.env.SMTP_SECURE === 'true';
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    this.transporter = nodemailer.createTransport({
      host: this.smtpHost,
      port: this.smtpPort,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  async getTransportHealth(): Promise<{ ok: boolean; host: string; port: number; error?: string }> {
    try {
      await this.transporter.verify();
      return { ok: true, host: this.smtpHost, port: this.smtpPort };
    } catch (err) {
      return {
        ok: false,
        host: this.smtpHost,
        port: this.smtpPort,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Queues an email into BullMQ (lms-mail) and records a relational EmailDeliveryLog. */
  async enqueueEmail(input: {
    organizationId: string;
    userId?: string;
    enrollmentId?: string;
    toEmail: string;
    category: EmailCategory;
    templateKey: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<string> {
    const log = await this.prisma.emailDeliveryLog.create({
      data: {
        organizationId: input.organizationId,
        userId: input.userId,
        enrollmentId: input.enrollmentId,
        toEmail: input.toEmail,
        category: input.category,
        templateKey: input.templateKey,
        subject: input.subject,
        status: EmailStatus.QUEUED,
      },
    });

    await this.redis.queues[QUEUE_NAMES.MAIL].add(
      input.templateKey,
      {
        logId: log.id,
        toEmail: input.toEmail,
        category: input.category,
        subject: input.subject,
        html: input.html,
        text: input.text,
      } satisfies MailJobPayload,
      {
        jobId: log.id,
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 500,
      },
    );

    return log.id;
  }

  /** Executed by the Mail BullMQ Worker with exponential backoff retries. */
  async deliverQueuedEmail(payload: MailJobPayload): Promise<void> {
    try {
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: payload.toEmail,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        headers: {
          'X-MERP-Category': payload.category,
          'X-MERP-Log-Id': payload.logId,
          'List-Unsubscribe': '<mailto:unsubscribe@merp.academy>',
        },
      });

      await this.prisma.emailDeliveryLog.update({
        where: { id: payload.logId },
        data: {
          status: EmailStatus.SENT,
          providerMsgId: info.messageId,
          errorMessage: null,
          sentAt: new Date(),
        },
      });
    } catch (err) {
      await this.prisma.emailDeliveryLog.update({
        where: { id: payload.logId },
        data: {
          status: EmailStatus.FAILED,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
      throw err;
    }
  }

  async getRetryableFailedLog(organizationId: string, logId: string) {
    const log = await this.prisma.emailDeliveryLog.findFirst({
      where: { id: logId, organizationId },
    });
    if (!log) throw new NotFoundException('Email delivery log not found');
    if (log.status !== EmailStatus.FAILED) {
      throw new BadRequestException('Only FAILED email deliveries can be retried');
    }
    if (log.category === EmailCategory.OTP) {
      throw new BadRequestException('Expired OTP emails cannot be replayed; user must request a new code');
    }
    return log;
  }

  /** Sends transactional OTP immediately (no plaintext OTP persisted in DB) and logs delivery. */
  async sendOtpEmail(to: string, otp: string, expiresMinutes = 10, organizationId?: string, userId?: string): Promise<void> {
    const tpl = renderOtpTemplate(otp, expiresMinutes);
    try {
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
      });
      if (organizationId) {
        await this.prisma.emailDeliveryLog.create({
          data: {
            organizationId,
            userId,
            toEmail: to,
            category: EmailCategory.OTP,
            templateKey: 'verification.otp',
            subject: tpl.subject,
            status: EmailStatus.SENT,
            providerMsgId: info.messageId,
            sentAt: new Date(),
          },
        });
      }
    } catch (err) {
      this.logger.warn(`OTP email delivery failed for ${to}: ${String(err)}`);
      if (organizationId) {
        await this.prisma.emailDeliveryLog
          .create({
            data: {
              organizationId,
              userId,
              toEmail: to,
              category: EmailCategory.OTP,
              templateKey: 'verification.otp',
              subject: tpl.subject,
              status: EmailStatus.FAILED,
              errorMessage: err instanceof Error ? err.message : String(err),
            },
          })
          .catch(() => undefined);
      }
    }
  }

  async sendCertificateEmail(
    to: string,
    learnerName: string,
    courseTitle: string,
    verificationHash: string,
    organizationId?: string,
    userId?: string,
    enrollmentId?: string,
  ): Promise<void> {
    const tpl = renderCertificateTemplate(learnerName, courseTitle, verificationHash);
    if (organizationId) {
      await this.enqueueEmail({
        organizationId,
        userId,
        enrollmentId,
        toEmail: to,
        category: EmailCategory.CERTIFICATE,
        templateKey: 'certificate.issued',
        ...tpl,
      });
      return;
    }
    await this.transporter.sendMail({ from: this.fromAddress, to, ...tpl }).catch(() => undefined);
  }

  /** Sends branded LMS onboarding credentials to the learner's personal email (never logs plaintext password). */
  async sendOnboardingCredentialsEmail(input: {
    organizationId: string;
    userId: string;
    toEmail: string;
    fullName: string;
    lmsEmail: string;
    tempPassword: string;
    courseTitle: string;
    lmsUrl: string;
  }): Promise<string> {
    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin:0 0 12px;color:#0f172a;">Welcome to MERP Academy, ${input.fullName}!</h2>
        <p style="color:#334155;font-size:15px;line-height:1.6;">
          Your institutional LMS account is ready for <strong>${input.courseTitle}</strong>. Your first 2 modules are unlocked immediately.
        </p>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin:18px 0;">
          <p style="margin:0 0 6px;font-size:13px;color:#64748b;">LMS Login Email</p>
          <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#0f172a;">${input.lmsEmail}</p>
          <p style="margin:0 0 6px;font-size:13px;color:#64748b;">Temporary Password (change on first login)</p>
          <p style="margin:0;font-size:15px;font-weight:700;font-family:monospace;color:#0f172a;">${input.tempPassword}</p>
        </div>
        <a href="${input.lmsUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">
          Open MERP LMS &amp; Start Learning
        </a>
        <p style="color:#64748b;font-size:12px;margin-top:18px;">
          For your security, you will be prompted to set a permanent password on your first sign-in.
        </p>
      </div>
    `;
    return this.enqueueEmail({
      organizationId: input.organizationId,
      userId: input.userId,
      toEmail: input.toEmail,
      category: EmailCategory.ONBOARDING_CREDENTIALS,
      templateKey: 'student_onboarding_credentials',
      subject: `Your MERP Academy LMS Login Credentials — ${input.courseTitle}`,
      html,
      text: `Welcome ${input.fullName}! Log in at ${input.lmsUrl} with ${input.lmsEmail} and temporary password ${input.tempPassword}.`,
    });
  }

  /** Sends personalized Module 2 discount offer & countdown reminder with unique /pay/:token link. */
  async sendOfferReminderEmail(input: {
    organizationId: string;
    userId: string;
    enrollmentId: string;
    toEmail: string;
    fullName: string;
    courseTitle: string;
    promoCode: string;
    discountPct: number;
    originalAmountCents: number;
    discountedAmountCents: number;
    currency: string;
    daysRemaining: number;
    payUrl: string;
  }): Promise<string> {
    const fmt = (cents: number) => `${input.currency} ${(cents / 100).toLocaleString()}`;
    const urgency =
      input.daysRemaining <= 1
        ? 'Final 24 hours before your offer expires'
        : `${input.daysRemaining} days left to lock in your discount`;
    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <p style="color:#2563eb;font-size:12px;font-weight:700;text-transform:uppercase;margin:0 0 8px;">${urgency}</p>
        <h2 style="margin:0 0 12px;color:#0f172a;">You earned ${input.discountPct}% OFF ${input.courseTitle}</h2>
        <p style="color:#334155;font-size:15px;line-height:1.6;">
          Hi ${input.fullName}, congrats on finishing your first 2 modules! Unlock all remaining modules, AI Tutor support, capstone labs, and your verified certificate at your exclusive rate:
        </p>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:16px;margin:18px 0;">
          <p style="margin:0 0 4px;font-size:13px;color:#64748b;">Your Personal Promo Code</p>
          <p style="margin:0 0 12px;font-size:18px;font-weight:800;font-family:monospace;color:#0f172a;">${input.promoCode}</p>
          <p style="margin:0;font-size:15px;color:#0f172a;">
            <span style="text-decoration:line-through;color:#94a3b8;">${fmt(input.originalAmountCents)}</span>
            <strong style="margin-left:8px;color:#16a34a;">${fmt(input.discountedAmountCents)}</strong>
            <span style="font-size:12px;color:#64748b;"> (${input.discountPct}% off)</span>
          </p>
        </div>
        <a href="${input.payUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;">
          Complete Enrollment with My ${input.discountPct}% Discount
        </a>
        <p style="color:#64748b;font-size:12px;margin-top:18px;">
          This personalized link is tied exclusively to your MERP Academy account. Once expired, tuition returns to ${fmt(input.originalAmountCents)}.
        </p>
      </div>
    `;
    return this.enqueueEmail({
      organizationId: input.organizationId,
      userId: input.userId,
      enrollmentId: input.enrollmentId,
      toEmail: input.toEmail,
      category: EmailCategory.OFFER_REMINDER,
      templateKey: 'module2_offer_reminder',
      subject: `${input.fullName}, ${input.discountPct}% OFF ${input.courseTitle} (${urgency})`,
      html,
      text: `Hi ${input.fullName}, you earned ${input.discountPct}% OFF ${input.courseTitle} with code ${input.promoCode}. Pay securely before expiry at ${input.payUrl}`,
    });
  }
}
