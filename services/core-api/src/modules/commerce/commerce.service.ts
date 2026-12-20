import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  CourseStatus,
  EnrollmentStatus,
  OrderStatus,
  OutboxStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaystackProvider } from './providers/paystack.provider';
import { StripeProvider } from './providers/stripe.provider';

@Injectable()
export class CommerceService {
  private readonly logger = new Logger(CommerceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackProvider,
    private readonly stripe: StripeProvider,
  ) {}

  async createCoupon(
    organizationId: string,
    dto: { code: string; discountPct: number; maxUses?: number; expiresAt?: string },
  ) {
    if (dto.discountPct < 1 || dto.discountPct > 100) {
      throw new BadRequestException('discountPct must be between 1 and 100');
    }
    return this.prisma.coupon.create({
      data: {
        organizationId,
        code: dto.code.trim().toUpperCase(),
        discountPct: dto.discountPct,
        maxUses: dto.maxUses ?? 100,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
    });
  }

  async createCheckoutOrder(
    organizationId: string,
    userId: string,
    courseId: string,
    couponCode?: string,
    options?: { provider?: 'PAYSTACK' | 'STRIPE'; callbackUrl?: string },
  ) {
    const [course, user] = await Promise.all([
      this.prisma.course.findFirst({
        where: { id: courseId, organizationId, status: CourseStatus.PUBLISHED },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      }),
    ]);
    if (!course) throw new NotFoundException('Published course not found');
    if (!user) throw new NotFoundException('Learner account not found');

    const alreadyEnrolled = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (alreadyEnrolled) {
      throw new ConflictException('Already enrolled in this course');
    }

    let couponId: string | null = null;
    let finalAmount = course.priceCents;

    if (couponCode?.trim()) {
      const coupon = await this.prisma.coupon.findUnique({
        where: {
          organizationId_code: { organizationId, code: couponCode.trim().toUpperCase() },
        },
      });
      if (
        !coupon ||
        !coupon.isActive ||
        coupon.usedCount >= coupon.maxUses ||
        (coupon.expiresAt && coupon.expiresAt < new Date()) ||
        (coupon.userId && coupon.userId !== userId) ||
        (coupon.courseId && coupon.courseId !== courseId)
      ) {
        throw new BadRequestException('Invalid, expired, or ineligible coupon code');
      }
      couponId = coupon.id;
      finalAmount = Math.max(0, Math.round(course.priceCents * (1 - coupon.discountPct / 100)));
    }

    const order = await this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { organizationId, userId, courseId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.FAILED },
      });

      const isFreeOrFullDiscount = finalAmount === 0;
      const created = await tx.order.create({
        data: {
          organizationId,
          userId,
          courseId,
          couponId,
          amountCents: finalAmount,
          currency: course.currency,
          status: isFreeOrFullDiscount ? OrderStatus.PAID : OrderStatus.PENDING,
          paidAt: isFreeOrFullDiscount ? new Date() : null,
        },
      });

      if (isFreeOrFullDiscount) {
        if (couponId) {
          const couponRow = await tx.coupon.findUnique({ where: { id: couponId } });
          if (couponRow) {
            const inc = await tx.coupon.updateMany({
              where: { id: couponId, usedCount: { lt: couponRow.maxUses } },
              data: { usedCount: { increment: 1 } },
            });
            if (inc.count === 0) {
              throw new BadRequestException('Coupon redemption limit reached');
            }
          }
        }
        await tx.enrollment.upsert({
          where: { userId_courseId: { userId, courseId } },
          update: {},
          create: { userId, courseId, status: EnrollmentStatus.ENROLLED },
        });
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'Order',
            aggregateId: created.id,
            eventType: 'order.paid',
            payload: { orderId: created.id, organizationId, userId, courseId, amountCents: 0 },
            status: OutboxStatus.PENDING,
          },
        });
      }

      return created;
    });

    if (order.status === OrderStatus.PAID) {
      return { ...order, authorizationUrl: null, provider: 'FREE', reference: order.id };
    }

    const provider: 'PAYSTACK' | 'STRIPE' =
      options?.provider ?? (course.currency.toUpperCase() === 'NGN' ? 'PAYSTACK' : 'STRIPE');
    const baseCallback =
      options?.callbackUrl ||
      `${process.env.FRONTEND_URL || 'http://localhost:5173'}/app/checkout/callback`;
    const separator = baseCallback.includes('?') ? '&' : '?';

    if (provider === 'PAYSTACK') {
      const reference = `merp_${order.id}`;
      const init = await this.paystack.initializeTransaction({
        email: user.email,
        amountKobo: finalAmount,
        currency: course.currency,
        reference,
        callbackUrl: `${baseCallback}${separator}orderId=${order.id}&provider=PAYSTACK`,
        metadata: { orderId: order.id, courseId, userId, organizationId },
      });
      await this.prisma.order.update({
        where: { id: order.id },
        data: { providerRef: init.reference },
      });
      return {
        ...order,
        providerRef: init.reference,
        authorizationUrl: init.authorizationUrl,
        provider,
        reference: init.reference,
      };
    }

    const session = await this.stripe.createCheckoutSession({
      email: user.email,
      amountCents: finalAmount,
      currency: course.currency,
      courseTitle: course.title,
      orderId: order.id,
      successUrl: `${baseCallback}${separator}orderId=${order.id}&provider=STRIPE&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/courses/${course.slug}`,
    });
    await this.prisma.order.update({
      where: { id: order.id },
      data: { providerRef: session.sessionId },
    });
    return {
      ...order,
      providerRef: session.sessionId,
      authorizationUrl: session.authorizationUrl,
      provider,
      reference: session.sessionId,
    };
  }

  async verifyAndConfirmOrder(organizationId: string, userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, organizationId, userId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === OrderStatus.PAID) return order;
    if (!order.providerRef) return order;

    if (order.providerRef.startsWith('cs_')) {
      await this.settleStripeSession(order.providerRef);
      return this.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    }

    await this.settlePaystackReference(order.providerRef);
    return this.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  }

  /**
   * Settles a Paystack payment. The webhook body is never trusted for amount or ownership:
   * the reference is re-verified against Paystack's API and matched to a record we created.
   */
  async settlePaystackReference(reference: string) {
    const tx = await this.paystack.verifyTransaction(reference);
    if (!tx.paid) return { settled: false, reason: 'not_paid' as const };
    return this.settleVerifiedPayment(tx.reference, tx.amountKobo, tx.currency);
  }

  /** Settles a Stripe Checkout Session after re-fetching it from Stripe's API. */
  async settleStripeSession(sessionId: string) {
    const session = await this.stripe.retrieveSession(sessionId);
    if (!session.paid) return { settled: false, reason: 'not_paid' as const };
    return this.settleVerifiedPayment(session.sessionId, session.amountCents, session.currency);
  }

  /**
   * Matches a provider-verified payment to exactly one internal record by providerRef
   * (which we set when creating the checkout), then enforces amount and currency equality.
   */
  private async settleVerifiedPayment(providerRef: string, paidAmount: number, paidCurrency: string) {
    const currency = paidCurrency.toUpperCase();

    const order = await this.prisma.order.findUnique({ where: { providerRef } });
    if (order) {
      if (paidAmount < order.amountCents || currency !== order.currency.toUpperCase()) {
        this.logger.error(
          `Payment mismatch for order ${order.id}: paid ${paidAmount} ${currency}, expected ${order.amountCents} ${order.currency}`,
        );
        return { settled: false, reason: 'amount_mismatch' as const };
      }
      await this.confirmOrderPayment(order.id, providerRef);
      return { settled: true, kind: 'order' as const, id: order.id };
    }

    const sub = await this.prisma.userSubscription.findUnique({ where: { providerSubId: providerRef } });
    if (sub) {
      if (paidAmount < sub.amountCents || currency !== sub.currency.toUpperCase()) {
        this.logger.error(`Payment mismatch for subscription ${sub.id}`);
        return { settled: false, reason: 'amount_mismatch' as const };
      }
      await this.activateSubscription(sub.id);
      return { settled: true, kind: 'subscription' as const, id: sub.id };
    }

    const license = await this.prisma.teamLicense.findUnique({ where: { providerRef } });
    if (license) {
      if (paidAmount < license.amountCents || currency !== license.currency.toUpperCase()) {
        this.logger.error(`Payment mismatch for team license ${license.id}`);
        return { settled: false, reason: 'amount_mismatch' as const };
      }
      await this.activateTeamLicense(license.id);
      return { settled: true, kind: 'team_license' as const, id: license.id };
    }

    this.logger.warn(`Verified payment ${providerRef} has no matching internal record`);
    return { settled: false, reason: 'unknown_reference' as const };
  }

  /** Idempotently activates a paid subscription and restarts its billing period from payment time. */
  async activateSubscription(subscriptionId: string) {
    return this.prisma.$transaction(async (tx) => {
      const sub = await tx.userSubscription.findUnique({ where: { id: subscriptionId } });
      if (!sub || sub.status === SubscriptionStatus.ACTIVE) return sub;
      const durationMs = sub.currentPeriodEnd.getTime() - sub.currentPeriodStart.getTime();
      const now = new Date();
      const claimed = await tx.userSubscription.updateMany({
        where: { id: subscriptionId, status: { not: SubscriptionStatus.ACTIVE } },
        data: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + durationMs),
        },
      });
      if (claimed.count === 0) return sub;
      await tx.outboxEvent.create({
        data: {
          aggregateType: 'UserSubscription',
          aggregateId: sub.id,
          eventType: 'subscription.activated',
          payload: { subscriptionId: sub.id, userId: sub.userId, organizationId: sub.organizationId, planType: sub.planType },
          status: OutboxStatus.PENDING,
        },
      });
      return tx.userSubscription.findUnique({ where: { id: subscriptionId } });
    });
  }

  /** Idempotently marks a team license as PAID so seats can be allocated. */
  async activateTeamLicense(licenseId: string) {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.teamLicense.updateMany({
        where: { id: licenseId, status: { not: OrderStatus.PAID } },
        data: { status: OrderStatus.PAID, paidAt: new Date() },
      });
      const license = await tx.teamLicense.findUnique({ where: { id: licenseId } });
      if (claimed.count > 0 && license) {
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'TeamLicense',
            aggregateId: license.id,
            eventType: 'team_license.paid',
            payload: { licenseId: license.id, buyerUserId: license.buyerUserId, organizationId: license.organizationId },
            status: OutboxStatus.PENDING,
          },
        });
      }
      return license;
    });
  }

  /**
   * Idempotent, race-safe order confirmation. The PENDING/FAILED -> PAID transition is a
   * conditional update, so concurrent webhook + redirect verification cannot double-count
   * coupon redemptions or emit duplicate order.paid events.
   */
  async confirmOrderPayment(orderId: string, providerRef: string) {
    const existing = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) throw new NotFoundException('Order not found');
    if (existing.status === OrderStatus.PAID) return existing;

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id: orderId, status: { in: [OrderStatus.PENDING, OrderStatus.FAILED] } },
        data: { status: OrderStatus.PAID, providerRef, paidAt: new Date() },
      });
      const updated = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
      if (claimed.count === 0) return updated;

      if (updated.couponId) {
        // Payment already captured: honour it, but never push usage past maxUses.
        const coupon = await tx.coupon.findUnique({ where: { id: updated.couponId } });
        if (coupon) {
          await tx.coupon.updateMany({
            where: { id: coupon.id, usedCount: { lt: coupon.maxUses } },
            data: { usedCount: { increment: 1 } },
          });
        }
        await tx.personalizedOffer.updateMany({
          where: { couponId: updated.couponId, redeemedAt: null },
          data: { redeemedAt: new Date() },
        });
      }

      await tx.enrollment.upsert({
        where: { userId_courseId: { userId: updated.userId, courseId: updated.courseId } },
        update: {},
        create: {
          userId: updated.userId,
          courseId: updated.courseId,
          status: EnrollmentStatus.ENROLLED,
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'Order',
          aggregateId: updated.id,
          eventType: 'order.paid',
          payload: {
            orderId: updated.id,
            organizationId: updated.organizationId,
            userId: updated.userId,
            courseId: updated.courseId,
            amountCents: updated.amountCents,
          },
          status: OutboxStatus.PENDING,
        },
      });

      return updated;
    });
  }

  async listOrgOrdersAndRevenue(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [orders, totalOrders, paidAgg, coupons] = await Promise.all([
      this.prisma.order.findMany({
        where: { organizationId },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          course: { select: { id: true, title: true } },
          coupon: { select: { code: true, discountPct: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where: { organizationId } }),
      this.prisma.order.aggregate({
        where: { organizationId, status: OrderStatus.PAID },
        _sum: { amountCents: true },
        _count: { id: true },
      }),
      this.prisma.coupon.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      totalRevenueCents: paidAgg._sum.amountCents ?? 0,
      paidOrdersCount: paidAgg._count.id,
      orders,
      total: totalOrders,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(totalOrders / limit)),
      coupons,
    };
  }

  async listUserOrders(organizationId: string, userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where: { organizationId, userId },
        include: {
          course: { select: { id: true, title: true, slug: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where: { organizationId, userId } }),
    ]);
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }
}
