import { Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CommerceService } from './commerce.service';

/**
 * Speed-based reward discount:
 * - <= 24h from enroll to Module 2 completion: 15%
 * - <= 72h (3 days): 10%
 * - > 72h: 5% (hard floor — never goes below 5%)
 */
export function computeSpeedDiscountPct(hoursToComplete: number): 15 | 10 | 5 {
  if (hoursToComplete <= 24) return 15;
  if (hoursToComplete <= 72) return 10;
  return 5;
}

export function hashOfferToken(token: string): string {
  return createHash('sha256').update(token.trim()).digest('hex');
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class PersonalizedOffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly commerce: CommerceService,
  ) {}

  get frontendBaseUrl(): string {
    return process.env.FRONTEND_URL || 'http://localhost:5173';
  }

  /**
   * Issues a single-user, single-course, 7-day expiring promo code & signed /pay/:token link
   * when a preview learner finishes Modules 1 & 2 on a paid course.
   */
  async issueModule2RewardOffer(enrollmentId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        user: { select: { id: true, email: true, personalEmail: true, fullName: true } },
        course: {
          select: { id: true, organizationId: true, title: true, priceCents: true, currency: true },
        },
      },
    });
    if (!enrollment || enrollment.course.priceCents <= 0) return null;

    const existingOffer = await this.prisma.personalizedOffer.findUnique({
      where: {
        userId_courseId: { userId: enrollment.userId, courseId: enrollment.courseId },
      },
    });
    if (existingOffer) return existingOffer;

    const paidOrder = await this.prisma.order.findFirst({
      where: {
        userId: enrollment.userId,
        courseId: enrollment.courseId,
        status: OrderStatus.PAID,
      },
      select: { id: true },
    });
    if (paidOrder) return null;

    const hours = (Date.now() - enrollment.enrolledAt.getTime()) / 3_600_000;
    const discountPct = computeSpeedDiscountPct(hours);
    const code = `MERP${discountPct}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const rawToken = randomBytes(24).toString('hex');
    const tokenHash = hashOfferToken(rawToken);
    const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS);
    const originalAmountCents = enrollment.course.priceCents;
    const discountedAmountCents = Math.max(
      0,
      Math.round(originalAmountCents * (1 - discountPct / 100)),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({
        data: {
          organizationId: enrollment.course.organizationId,
          code,
          discountPct,
          maxUses: 1,
          usedCount: 0,
          isActive: true,
          userId: enrollment.userId,
          courseId: enrollment.courseId,
          source: 'MODULE2_REWARD',
          expiresAt,
        },
      });
      return tx.personalizedOffer.create({
        data: {
          organizationId: enrollment.course.organizationId,
          userId: enrollment.userId,
          courseId: enrollment.courseId,
          enrollmentId: enrollment.id,
          couponId: coupon.id,
          tokenHash,
          discountPct,
          originalAmountCents,
          discountedAmountCents,
          currency: enrollment.course.currency,
          expiresAt,
          lastReminderDay: 0,
        },
      });
    });

    const payUrl = `${this.frontendBaseUrl}/pay/${rawToken}`;
    await this.mail.sendOfferReminderEmail({
      organizationId: enrollment.course.organizationId,
      userId: enrollment.userId,
      enrollmentId: enrollment.id,
      toEmail: enrollment.user.personalEmail || enrollment.user.email,
      fullName: enrollment.user.fullName,
      courseTitle: enrollment.course.title,
      promoCode: code,
      discountPct,
      originalAmountCents,
      discountedAmountCents,
      currency: enrollment.course.currency,
      daysRemaining: 7,
      payUrl,
    });

    return { ...created, code, payUrl };
  }

  async getOfferByToken(token: string) {
    const tokenHash = hashOfferToken(token);
    const offer = await this.prisma.personalizedOffer.findUnique({
      where: { tokenHash },
      include: { coupon: true },
    });
    if (!offer) throw new NotFoundException('Payment link not found');

    const [user, course] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: offer.userId },
        select: { fullName: true, email: true },
      }),
      this.prisma.course.findUnique({
        where: { id: offer.courseId },
        select: { id: true, title: true, slug: true },
      }),
    ]);

    const expired = offer.expiresAt <= new Date() || !offer.coupon.isActive || offer.coupon.usedCount >= offer.coupon.maxUses;
    const redeemed = Boolean(offer.redeemedAt);

    return {
      courseId: offer.courseId,
      courseTitle: course?.title ?? 'Course',
      courseSlug: course?.slug ?? offer.courseId,
      learnerName: user?.fullName ?? 'Learner',
      lmsEmail: user?.email ?? '',
      promoCode: expired ? null : offer.coupon.code,
      discountPct: expired ? 0 : offer.discountPct,
      originalAmountCents: offer.originalAmountCents,
      effectiveAmountCents: expired ? offer.originalAmountCents : offer.discountedAmountCents,
      currency: offer.currency,
      expiresAt: offer.expiresAt.toISOString(),
      expired,
      redeemed,
    };
  }

  async checkoutOffer(token: string, callbackUrl?: string) {
    const tokenHash = hashOfferToken(token);
    const offer = await this.prisma.personalizedOffer.findUnique({
      where: { tokenHash },
      include: { coupon: true },
    });
    if (!offer) throw new NotFoundException('Payment link not found');

    const isCouponValid =
      offer.expiresAt > new Date() &&
      offer.coupon.isActive &&
      offer.coupon.usedCount < offer.coupon.maxUses;

    return this.commerce.createCheckoutOrder(
      offer.organizationId,
      offer.userId,
      offer.courseId,
      isCouponValid ? offer.coupon.code : undefined,
      { callbackUrl },
    );
  }
}
