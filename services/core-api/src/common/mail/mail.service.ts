import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly fromAddress: string;

  constructor() {
    this.fromAddress = process.env.SMTP_FROM || 'MERP Academy <no-reply@merp.academy>';
    const host = process.env.SMTP_HOST || 'localhost';
    const port = Number(process.env.SMTP_PORT || 1025);
    const secure = process.env.SMTP_SECURE === 'true';
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  async sendMail(input: { to: string; subject: string; html: string; text?: string }): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      });
    } catch (err) {
      this.logger.warn(`SMTP delivery failed for ${input.to}: ${String(err)}`);
    }
  }

  async sendOtpEmail(to: string, otp: string, expiresMinutes = 10): Promise<void> {
    await this.sendMail({
      to,
      subject: 'Your MERP Academy Verification Code',
      text: `Your verification code is ${otp}. It expires in ${expiresMinutes} minutes.`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:8px;">
          <h2 style="margin:0 0 12px;color:#0f172a;">Verify your email address</h2>
          <p style="color:#475569;">Use the 6-digit verification code below. It expires in <strong>${expiresMinutes} minutes</strong>.</p>
          <div style="margin:20px 0;padding:14px;background:#f1f5f9;border-radius:6px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#1e3a8a;">
            ${otp}
          </div>
          <p style="font-size:12px;color:#64748b;">If you did not request this code, you can safely ignore this email.</p>
        </div>
      `,
    });
  }

  async sendCertificateEmail(to: string, learnerName: string, courseTitle: string, verificationHash: string): Promise<void> {
    await this.sendMail({
      to,
      subject: `Certificate Issued: ${courseTitle}`,
      text: `Congratulations ${learnerName}! You earned a certificate for ${courseTitle}. Verification hash: ${verificationHash}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:8px;">
          <h2 style="margin:0 0 12px;color:#1e3a8a;">Certificate of Completion</h2>
          <p style="color:#334155;">Congratulations <strong>${learnerName}</strong>, you have completed <strong>${courseTitle}</strong>.</p>
          <p style="font-size:13px;color:#475569;">Verification Hash (SHA-256):<br/><code>${verificationHash}</code></p>
        </div>
      `,
    });
  }
}
