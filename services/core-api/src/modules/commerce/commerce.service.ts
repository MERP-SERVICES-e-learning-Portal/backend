import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, EnrollmentStatus, OrderStatus, OutboxStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class CommerceService {
  constructor(private readonly prisma: PrismaService) {}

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
  ) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId, status: CourseStatus.PUBLISHED },
    });
    if (!course) throw new NotFoundException('Published course not found');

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
        (coupon.expiresAt && coupon.expiresAt < new Date())
      ) {
        throw new BadRequestException('Invalid or expired coupon code');
      }
      couponId = coupon.id;
      finalAmount = Math.max(0, Math.round(course.priceCents * (1 - coupon.discountPct / 100)));
    }

    return this.prisma.$transaction(async (tx) => {
      const isFreeOrFullDiscount = finalAmount === 0;
      const order = await tx.order.create({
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
          await tx.coupon.update({
            where: { id: couponId },
            data: { usedCount: { increment: 1 } },
          });
        }
        await tx.enrollment.upsert({
          where: { userId_courseId: { userId, courseId } },
          update: {},
          create: { userId, courseId, status: EnrollmentStatus.ENROLLED },
        });
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'Order',
            aggregateId: order.id,
            eventType: 'order.paid',
            payload: { orderId: order.id, organizationId, userId, courseId, amountCents: 0 },
            status: OutboxStatus.PENDING,
          },
        });
      }

      return order;
    });
  }

  /** Idempotent payment webhook confirmation -> marks PAID, auto-enrolls, and emits order.paid. */
  async confirmOrderPayment(orderId: string, providerRef: string) {
    const existing = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) throw new NotFoundException('Order not found');
    if (existing.status === OrderStatus.PAID) return existing;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.PAID, providerRef, paidAt: new Date() },
      });

      if (updated.couponId) {
        await tx.coupon.update({
          where: { id: updated.couponId },
          data: { usedCount: { increment: 1 } },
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
