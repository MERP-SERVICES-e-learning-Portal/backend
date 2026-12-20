import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  SubscriptionPlanType,
  SubscriptionStatus,
  TeamInviteStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PaystackProvider } from './providers/paystack.provider';
import { StripeProvider } from './providers/stripe.provider';

export const PLAN_PRICING: Record<
  SubscriptionPlanType,
  { label: string; ngnKobo: number; usdCents: number; durationDays: number }
> = {
  MONTHLY_ALL_ACCESS: {
    label: 'All-Access Monthly Pass',
    ngnKobo: 25_000_00, // ₦25,000
    usdCents: 29_00, // $29
    durationDays: 30,
  },
  ANNUAL_ALL_ACCESS: {
    label: 'All-Access Annual Pass',
    ngnKobo: 240_000_00, // ₦240,000
    usdCents: 279_00, // $279
    durationDays: 365,
  },
  MERP_500_COHORT: {
    label: 'MERP 500 Intensive Cohort',
    ngnKobo: 350_000_00, // ₦350,000
    usdCents: 399_00, // $399
    durationDays: 90,
  },
};

export const B2B_SEAT_PRICE = {
  ngnKobo: 20_000_00, // ₦20,000 / seat
  usdCents: 24_00, // $24 / seat
  minSeats: 5,
  maxSeats: 500,
};

@Injectable()
export class CommercialPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackProvider,
    private readonly stripe: StripeProvider,
  ) {}

  getPricingCatalog() {
    return {
      plans: Object.entries(PLAN_PRICING).map(([planType, cfg]) => ({
        planType,
        ...cfg,
      })),
      b2bSeatPricing: B2B_SEAT_PRICE,
    };
  }

  async hasActiveCourseAccess(
    organizationId: string,
    userId: string,
    courseId: string,
  ): Promise<boolean> {
    const [enrollment, activeSub, activeSeat] = await Promise.all([
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true },
      }),
      this.prisma.userSubscription.findFirst({
        where: {
          organizationId,
          userId,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodEnd: { gt: new Date() },
        },
        select: { id: true },
      }),
      this.prisma.teamSeatInvite.findFirst({
        where: {
          acceptedByUserId: userId,
          status: TeamInviteStatus.ACCEPTED,
          license: {
            organizationId,
            status: OrderStatus.PAID,
            OR: [{ courseId: null }, { courseId }],
          },
        },
        select: { id: true },
      }),
    ]);
    return Boolean(enrollment || activeSub || activeSeat);
  }

  async checkoutSubscription(
    organizationId: string,
    userId: string,
    dto: {
      planType: SubscriptionPlanType;
      currency?: string;
      provider?: 'PAYSTACK' | 'STRIPE';
      callbackUrl?: string;
    },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) throw new NotFoundException('Learner not found');

    const cfg = PLAN_PRICING[dto.planType];
    const currency = (dto.currency || 'NGN').toUpperCase();
    const amountCents = currency === 'NGN' ? cfg.ngnKobo : cfg.usdCents;
    const provider: 'PAYSTACK' | 'STRIPE' =
      dto.provider ?? (currency === 'NGN' ? 'PAYSTACK' : 'STRIPE');

    const periodEnd = new Date(Date.now() + cfg.durationDays * 86_400_000);
    const sub = await this.prisma.userSubscription.create({
      data: {
        organizationId,
        userId,
        planType: dto.planType,
        status: SubscriptionStatus.PAST_DUE,
        provider,
        amountCents,
        currency,
        currentPeriodEnd: periodEnd,
      },
    });

    const baseCallback =
      dto.callbackUrl ||
      `${process.env.FRONTEND_URL || 'http://localhost:5173'}/app/orders`;
    const sep = baseCallback.includes('?') ? '&' : '?';

    if (provider === 'PAYSTACK') {
      const reference = `sub_${sub.id}`;
      const init = await this.paystack.initializeTransaction({
        email: user.email,
        amountKobo: amountCents,
        currency,
        reference,
        callbackUrl: `${baseCallback}${sep}subscriptionId=${sub.id}&provider=PAYSTACK`,
        metadata: { subscriptionId: sub.id, userId, organizationId, planType: dto.planType },
      });
      await this.prisma.userSubscription.update({
        where: { id: sub.id },
        data: { providerSubId: init.reference },
      });
      return { ...sub, authorizationUrl: init.authorizationUrl, reference: init.reference };
    }

    const session = await this.stripe.createCheckoutSession({
      email: user.email,
      amountCents,
      currency,
      courseTitle: cfg.label,
      orderId: sub.id,
      successUrl: `${baseCallback}${sep}subscriptionId=${sub.id}&provider=STRIPE`,
      cancelUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/pricing`,
    });
    await this.prisma.userSubscription.update({
      where: { id: sub.id },
      data: { providerSubId: session.sessionId },
    });
    return { ...sub, authorizationUrl: session.authorizationUrl, reference: session.sessionId };
  }

  async getMySubscription(organizationId: string, userId: string) {
    return this.prisma.userSubscription.findFirst({
      where: { organizationId, userId, status: SubscriptionStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
    });
  }

  async cancelMySubscription(organizationId: string, userId: string) {
    const active = await this.getMySubscription(organizationId, userId);
    if (!active) throw new NotFoundException('No active subscription found');
    return this.prisma.userSubscription.update({
      where: { id: active.id },
      data: { cancelAtPeriodEnd: true },
    });
  }

  async checkoutTeamLicense(
    organizationId: string,
    buyerUserId: string,
    dto: {
      companyName: string;
      totalSeats: number;
      courseId?: string;
      currency?: string;
      provider?: 'PAYSTACK' | 'STRIPE';
      callbackUrl?: string;
    },
  ) {
    if (dto.totalSeats < B2B_SEAT_PRICE.minSeats || dto.totalSeats > B2B_SEAT_PRICE.maxSeats) {
      throw new BadRequestException(
        `Team seats must be between ${B2B_SEAT_PRICE.minSeats} and ${B2B_SEAT_PRICE.maxSeats}`,
      );
    }
    const buyer = await this.prisma.user.findUnique({
      where: { id: buyerUserId },
      select: { email: true },
    });
    if (!buyer) throw new NotFoundException('Buyer account not found');

    const currency = (dto.currency || 'NGN').toUpperCase();
    const unitPrice = currency === 'NGN' ? B2B_SEAT_PRICE.ngnKobo : B2B_SEAT_PRICE.usdCents;
    const amountCents = unitPrice * dto.totalSeats;
    const provider: 'PAYSTACK' | 'STRIPE' =
      dto.provider ?? (currency === 'NGN' ? 'PAYSTACK' : 'STRIPE');

    const license = await this.prisma.teamLicense.create({
      data: {
        organizationId,
        buyerUserId,
        companyName: dto.companyName.trim(),
        courseId: dto.courseId ?? null,
        totalSeats: dto.totalSeats,
        amountCents,
        currency,
        status: OrderStatus.PENDING,
      },
    });

    const baseCallback =
      dto.callbackUrl ||
      `${process.env.FRONTEND_URL || 'http://localhost:5173'}/app/team`;
    const sep = baseCallback.includes('?') ? '&' : '?';

    if (provider === 'PAYSTACK') {
      const reference = `team_${license.id}`;
      const init = await this.paystack.initializeTransaction({
        email: buyer.email,
        amountKobo: amountCents,
        currency,
        reference,
        callbackUrl: `${baseCallback}${sep}licenseId=${license.id}&provider=PAYSTACK`,
        metadata: { licenseId: license.id, buyerUserId, organizationId },
      });
      await this.prisma.teamLicense.update({
        where: { id: license.id },
        data: { providerRef: init.reference },
      });
      return { ...license, authorizationUrl: init.authorizationUrl, reference: init.reference };
    }

    const session = await this.stripe.createCheckoutSession({
      email: buyer.email,
      amountCents,
      currency,
      courseTitle: `${dto.companyName} — ${dto.totalSeats} Team Seats`,
      orderId: license.id,
      successUrl: `${baseCallback}${sep}licenseId=${license.id}&provider=STRIPE`,
      cancelUrl: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/pricing`,
    });
    await this.prisma.teamLicense.update({
      where: { id: license.id },
      data: { providerRef: session.sessionId },
    });
    return { ...license, authorizationUrl: session.authorizationUrl, reference: session.sessionId };
  }

  async listMyTeamLicenses(organizationId: string, buyerUserId: string) {
    return this.prisma.teamLicense.findMany({
      where: { organizationId, buyerUserId },
      include: {
        course: { select: { id: true, title: true } },
        invites: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async inviteTeamSeat(
    organizationId: string,
    buyerUserId: string,
    licenseId: string,
    email: string,
  ) {
    const license = await this.prisma.teamLicense.findFirst({
      where: { id: licenseId, organizationId, buyerUserId },
    });
    if (!license) throw new NotFoundException('Team license not found');
    if (license.status !== OrderStatus.PAID) {
      throw new ForbiddenException('Team license payment must be confirmed before inviting seats');
    }
    if (license.usedSeats >= license.totalSeats) {
      throw new ConflictException('All licensed team seats have been allocated');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const token = randomBytes(18).toString('hex');

    return this.prisma.$transaction(async (tx) => {
      const invite = await tx.teamSeatInvite.create({
        data: {
          licenseId,
          email: normalizedEmail,
          token,
          status: TeamInviteStatus.PENDING,
        },
      });
      await tx.teamLicense.update({
        where: { id: licenseId },
        data: { usedSeats: { increment: 1 } },
      });
      return invite;
    });
  }

  async acceptTeamInvite(userId: string, token: string) {
    const [invite, user] = await Promise.all([
      this.prisma.teamSeatInvite.findUnique({
        where: { token },
        include: { license: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, organizationId: true },
      }),
    ]);
    if (!invite || invite.status !== TeamInviteStatus.PENDING) {
      throw new NotFoundException('Team seat invite not found or already used');
    }
    if (!user) {
      throw new NotFoundException('User account not found');
    }
    if (user.organizationId !== invite.license.organizationId) {
      throw new ForbiddenException('This invite belongs to a different organization');
    }
    if (user.email.trim().toLowerCase() !== invite.email.trim().toLowerCase()) {
      throw new ForbiddenException('This seat invite was issued to a different email address');
    }
    if (invite.license.status !== OrderStatus.PAID) {
      throw new ForbiddenException('Team license is not active');
    }

    const claimed = await this.prisma.teamSeatInvite.updateMany({
      where: { id: invite.id, status: TeamInviteStatus.PENDING },
      data: {
        status: TeamInviteStatus.ACCEPTED,
        acceptedByUserId: userId,
        acceptedAt: new Date(),
      },
    });
    if (claimed.count === 0) {
      throw new ConflictException('Team seat invite has already been accepted');
    }
    return this.prisma.teamSeatInvite.findUniqueOrThrow({ where: { id: invite.id } });
  }

  async getOrCreateReferralCode(organizationId: string, userId: string) {
    const existing = await this.prisma.referralCode.findUnique({
      where: { userId },
    });
    if (existing) return existing;

    const code = `MERP-${randomBytes(3).toString('hex').toUpperCase()}`;
    return this.prisma.referralCode.create({
      data: { organizationId, userId, code },
    });
  }

  async getRevenueBreakdown(organizationId: string) {
    const [courseAgg, activeSubs, teamAgg] = await Promise.all([
      this.prisma.order.aggregate({
        where: { organizationId, status: OrderStatus.PAID },
        _sum: { amountCents: true },
        _count: true,
      }),
      this.prisma.userSubscription.findMany({
        where: { organizationId, status: SubscriptionStatus.ACTIVE },
        select: { planType: true, amountCents: true, currency: true },
      }),
      this.prisma.teamLicense.aggregate({
        where: { organizationId, status: OrderStatus.PAID },
        _sum: { amountCents: true, totalSeats: true },
        _count: true,
      }),
    ]);

    const subscriptionRevenueCents = activeSubs.reduce((sum, s) => sum + s.amountCents, 0);
    return {
      singleCourses: {
        revenueCents: courseAgg._sum.amountCents ?? 0,
        orderCount: courseAgg._count,
      },
      subscriptions: {
        activeCount: activeSubs.length,
        revenueCents: subscriptionRevenueCents,
      },
      teamLicenses: {
        licenseCount: teamAgg._count,
        totalSeats: teamAgg._sum.totalSeats ?? 0,
        revenueCents: teamAgg._sum.amountCents ?? 0,
      },
    };
  }
}
