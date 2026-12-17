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
}
