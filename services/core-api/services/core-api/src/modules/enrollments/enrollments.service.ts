import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, EnrollmentStatus, OrderStatus, OutboxStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async enroll(organizationId: string, userId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId, status: CourseStatus.PUBLISHED },
    });
    if (!course) {
      throw new NotFoundException('Published course not found in this organization');
    }

    if (course.priceCents > 0) {
      const paidOrder = await this.prisma.order.findFirst({
        where: { organizationId, userId, courseId, status: OrderStatus.PAID },
      });
      if (!paidOrder) {
        throw new ForbiddenException('Payment required before enrolling in this paid course');
      }
    }

    return this.prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: {},
      create: { userId, courseId, status: EnrollmentStatus.ENROLLED },
    });
  }

  async listMyEnrollments(userId: string) {
    return this.prisma.enrollment.findMany({
      where: { userId },
      include: {
        course: { select: { id: true, title: true, slug: true, description: true } },
        certificate: { select: { verificationHash: true, issuedAt: true } },
      },
      orderBy: { lastActivityAt: 'desc' },
    });
  }

  /** Returns enrollment progress plus computed drip-unlock status per module. */
  async getEnrollmentDetail(userId: string, enrollmentId: string) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, userId },
      include: {
        course: {
          include: {
            modules: {
              orderBy: { sortOrder: 'asc' },
              include: { lessons: { orderBy: { sortOrder: 'asc' } } },
            },
          },
        },
        lessonProgress: true,
        certificate: true,
      },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');

    const daysSinceEnroll = Math.floor(
      (Date.now() - enrollment.enrolledAt.getTime()) / (1000 * 60 * 60 * 24),
    );
    const modulesWithDrip = enrollment.course.modules.map((mod) => ({
      ...mod,
      isUnlocked: daysSinceEnroll >= mod.unlockAfter,
      unlocksInDays: Math.max(0, mod.unlockAfter - daysSinceEnroll),
    }));

    return {
      ...enrollment,
      course: { ...enrollment.course, modules: modulesWithDrip },
    };
  }

  /**
   * Idempotent lesson progress heartbeat.
   * Automatically recalculates course completion % and emits `course.completed` via Outbox.
   */
  async recordProgress(
    userId: string,
    enrollmentId: string,
    lessonId: string,
    watchedSeconds: number,
  ) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, userId },
      include: { course: { include: { modules: { include: { lessons: true } } } } },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');

    const lesson = enrollment.course.modules
      .flatMap((m) => m.lessons)
      .find((l) => l.id === lessonId);
    if (!lesson) throw new NotFoundException('Lesson does not belong to enrolled course');

    const isLessonDone =
      lesson.durationSeconds === 0 || watchedSeconds >= Math.floor(lesson.durationSeconds * 0.9);

    return this.prisma.$transaction(async (tx) => {
      const progress = await tx.lessonProgress.upsert({
        where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
        update: {
          watchedSeconds: { set: watchedSeconds },
          isCompleted: isLessonDone ? true : undefined,
          completedAt: isLessonDone ? new Date() : undefined,
        },
        create: {
          enrollmentId,
          lessonId,
          watchedSeconds,
          isCompleted: isLessonDone,
          completedAt: isLessonDone ? new Date() : null,
        },
      });

      const totalLessons = enrollment.course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
      const completedCount = await tx.lessonProgress.count({
        where: { enrollmentId, isCompleted: true },
      });
      const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
      const isCourseCompleted = totalLessons > 0 && completedCount >= totalLessons;

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          progressPct,
          lastActivityAt: new Date(),
          status: isCourseCompleted ? EnrollmentStatus.COMPLETED : EnrollmentStatus.IN_PROGRESS,
          completedAt: isCourseCompleted && !enrollment.completedAt ? new Date() : enrollment.completedAt,
        },
      });

      if (isCourseCompleted && enrollment.status !== EnrollmentStatus.COMPLETED) {
        await tx.outboxEvent.create({
          data: {
            aggregateType: 'Enrollment',
            aggregateId: enrollmentId,
            eventType: 'course.completed',
            payload: {
              enrollmentId,
              organizationId: enrollment.course.organizationId,
              userId: enrollment.userId,
              courseId: enrollment.courseId,
            },
            status: OutboxStatus.PENDING,
          },
        });
      }

      return { progress, progressPct, isCourseCompleted };
    });
  }
}
