import { Injectable, NotFoundException } from '@nestjs/common';
import { EnrollmentStatus, OutboxStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async enroll(userId: string, courseId: string) {
    return this.prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: {},
      create: { userId, courseId, status: EnrollmentStatus.ENROLLED },
    });
  }

  /**
   * Idempotent lesson progress heartbeat.
   * Automatically recalculates course completion % and emits `course.completed` via Outbox.
   */
  async recordProgress(enrollmentId: string, lessonId: string, watchedSeconds: number) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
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
            payload: { enrollmentId, userId: enrollment.userId, courseId: enrollment.courseId },
            status: OutboxStatus.PENDING,
          },
        });
      }

      return { progress, progressPct, isCourseCompleted };
    });
  }
}
