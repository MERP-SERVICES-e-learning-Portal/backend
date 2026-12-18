import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, EngagementRisk, EnrollmentStatus, OrderStatus, OutboxStatus } from '@prisma/client';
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
   * Idempotent lesson progress heartbeat with anti-forgery protections:
   * 1. Enforces module drip-unlock schedule.
   * 2. Clamps watch-time advancement to <= 120s per heartbeat to prevent instant spoofing.
   * 3. Requires all course assessments to be passed before awarding course completion & certificate.
   */
  async recordProgress(
    userId: string,
    enrollmentId: string,
    lessonId: string,
    watchedSeconds: number,
    completed?: boolean,
  ) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, userId },
      include: {
        course: {
          include: {
            modules: {
              include: {
                lessons: {
                  include: {
                    assessments: { select: { id: true } },
                    mediaAssets: { select: { id: true }, take: 1 },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');

    let targetModule: (typeof enrollment.course.modules)[number] | undefined;
    let targetLesson: (typeof enrollment.course.modules)[number]['lessons'][number] | undefined;
    for (const mod of enrollment.course.modules) {
      const found = mod.lessons.find((l) => l.id === lessonId);
      if (found) {
        targetModule = mod;
        targetLesson = found;
        break;
      }
    }
    if (!targetLesson || !targetModule) {
      throw new NotFoundException('Lesson does not belong to enrolled course');
    }

    const daysSinceEnroll = Math.floor(
      (Date.now() - enrollment.enrolledAt.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysSinceEnroll < targetModule.unlockAfter) {
      throw new ForbiddenException(
        `Module is locked. Unlocks in ${targetModule.unlockAfter - daysSinceEnroll} day(s).`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.lessonProgress.findUnique({
        where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
      });

      const prevWatched = existing?.watchedSeconds ?? 0;
      const clampedWatched = Math.max(prevWatched, Math.min(watchedSeconds, prevWatched + 120));
      const hasVideoAsset = targetLesson.mediaAssets.length > 0;
      const isLessonDone =
        Boolean(existing?.isCompleted) ||
        targetLesson.durationSeconds === 0 ||
        (Boolean(completed) && !hasVideoAsset) ||
        clampedWatched >= Math.floor(targetLesson.durationSeconds * 0.9);

      const progress = await tx.lessonProgress.upsert({
        where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
        update: {
          watchedSeconds: clampedWatched,
          isCompleted: isLessonDone,
          completedAt: isLessonDone ? existing?.completedAt ?? new Date() : null,
        },
        create: {
          enrollmentId,
          lessonId,
          watchedSeconds: clampedWatched,
          isCompleted: isLessonDone,
          completedAt: isLessonDone ? new Date() : null,
        },
      });

      const allLessons = enrollment.course.modules.flatMap((m) => m.lessons);
      const totalLessons = allLessons.length;
      const completedCount = await tx.lessonProgress.count({
        where: { enrollmentId, isCompleted: true },
      });

      const requiredAssessmentIds = allLessons.flatMap((l) => l.assessments.map((a) => a.id));
      let allAssessmentsPassed = true;
      if (requiredAssessmentIds.length > 0) {
        const passedSubmissions = await tx.submission.findMany({
          where: {
            enrollmentId,
            assessmentId: { in: requiredAssessmentIds },
            grade: { is: { passed: true } },
          },
          select: { assessmentId: true },
          distinct: ['assessmentId'],
        });
        allAssessmentsPassed = passedSubmissions.length >= requiredAssessmentIds.length;
      }

      const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
      const isCourseCompleted =
        totalLessons > 0 && completedCount >= totalLessons && allAssessmentsPassed;

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: {
          progressPct,
          lastActivityAt: new Date(),
          engagementTier: 0,
          engagementRisk: EngagementRisk.HEALTHY,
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
      } else {
        for (const milestone of [50, 75]) {
          if (enrollment.progressPct < milestone && progressPct >= milestone) {
            await tx.outboxEvent.create({
              data: {
                aggregateType: 'Enrollment',
                aggregateId: enrollmentId,
                eventType: 'enrollment.milestone_reached',
                payload: {
                  enrollmentId,
                  organizationId: enrollment.course.organizationId,
                  milestonePct: milestone,
                },
                status: OutboxStatus.PENDING,
              },
            });
          }
        }
      }

      return { progress, progressPct, isCourseCompleted };
    });
  }
}
