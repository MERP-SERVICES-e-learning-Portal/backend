import { BadRequestException, Injectable } from '@nestjs/common';
import { OutboxStatus, StorageZone, VerificationStatus } from '@prisma/client';
import { createHash, randomInt } from 'crypto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly s3: S3StorageService,
    private readonly mail: MailService,
  ) {}

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }

  async requestEmailOtp(organizationId: string, userId: string, email: string) {
    const otp = String(randomInt(100000, 999999));
    const otpKey = `otp:email:${userId}`;
    const attemptsKey = `otp:email:attempts:${userId}`;

    await this.redis.client.set(otpKey, this.hashOtp(otp), 'EX', 600);
    await this.redis.client.del(attemptsKey);

    await this.prisma.outboxEvent.create({
      data: {
        aggregateType: 'User',
        aggregateId: userId,
        eventType: 'verification.email_otp_requested',
        payload: { userId, organizationId, email, expiresInSeconds: 600 },
        status: OutboxStatus.PENDING,
      },
    });

    await this.mail.sendOtpEmail(email, otp, 10, organizationId, userId);

    return { sent: true, expiresInSeconds: 600 };
  }

  async confirmEmailOtp(userId: string, otp: string) {
    const otpKey = `otp:email:${userId}`;
    const attemptsKey = `otp:email:attempts:${userId}`;

    const attempts = await this.redis.client.incr(attemptsKey);
    if (attempts === 1) await this.redis.client.expire(attemptsKey, 600);
    if (attempts > 5) {
      throw new BadRequestException('Maximum OTP attempts exceeded. Request a new code.');
    }

    const expectedHash = await this.redis.client.get(otpKey);
    if (!expectedHash || expectedHash !== this.hashOtp(otp)) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    await this.redis.client.del(otpKey, attemptsKey);

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        emailVerifiedAt: new Date(),
        verificationStatus: VerificationStatus.EMAIL_VERIFIED,
      },
      select: { id: true, email: true, verificationStatus: true, emailVerifiedAt: true },
    });
  }

  async presignKycUpload(organizationId: string, userId: string, filename: string, mimeType: string) {
    return this.s3.createPresignedUpload({
      organizationId,
      ownerUserId: userId,
      zone: StorageZone.KYC_PRIVATE,
      filename,
      mimeType,
    });
  }

  async submitIdentityKyc(
    organizationId: string,
    userId: string,
    dto: { documentType: string; documentNumber: string; s3DocumentKey: string },
  ) {
    if (!dto.s3DocumentKey.startsWith(`kyc-private/${organizationId}/${userId}/`)) {
      throw new BadRequestException('Invalid KYC document storage key');
    }
    return this.prisma.$transaction(async (tx) => {
      const verification = await tx.userVerification.create({
        data: {
          userId,
          documentType: dto.documentType,
          documentNumber: dto.documentNumber,
          s3DocumentKey: dto.s3DocumentKey,
          status: VerificationStatus.PENDING_REVIEW,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { verificationStatus: VerificationStatus.PENDING_REVIEW },
      });

      return verification;
    });
  }

  async getMyStatus(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        verificationStatus: true,
        emailVerifiedAt: true,
        verifications: { orderBy: { submittedAt: 'desc' }, take: 5 },
      },
    });
  }
}
