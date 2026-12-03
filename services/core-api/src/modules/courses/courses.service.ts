import { Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, OutboxStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async createCourse(
    organizationId: string,
    instructorId: string,
    dto: { title: string; slug: string; description: string; passingScore?: number },
  ) {
    return this.prisma.course.create({
      data: {
        organizationId,
        instructorId,
        title: dto.title,
        slug: dto.slug,
        description: dto.description,
        passingScore: dto.passingScore ?? 70,
        status: CourseStatus.DRAFT,
      },
    });
  }

  async addModule(courseId: string, dto: { title: string; sortOrder: number; unlockAfter?: number }) {
    return this.prisma.module.create({
      data: {
        courseId,
        title: dto.title,
        sortOrder: dto.sortOrder,
        unlockAfter: dto.unlockAfter ?? 0,
      },
    });
  }

  async addLesson(
    moduleId: string,
    dto: { title: string; sortOrder: number; durationSeconds?: number; isPreview?: boolean },
  ) {
    return this.prisma.lesson.create({
      data: {
        moduleId,
        title: dto.title,
        sortOrder: dto.sortOrder,
        durationSeconds: dto.durationSeconds ?? 0,
        isPreview: dto.isPreview ?? false,
      },
    });
  }

  /** Registers an uploaded media asset and atomically emits a Transactional Outbox event. */
  async registerMediaAsset(lessonId: string, s3RawKey: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException('Lesson not found');

    return this.prisma.$transaction(async (tx) => {
      const asset = await tx.mediaAsset.create({
        data: { lessonId, s3RawKey },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'MediaAsset',
          aggregateId: asset.id,
          eventType: 'media.uploaded',
          payload: { mediaAssetId: asset.id, lessonId, s3RawKey },
          status: OutboxStatus.PENDING,
        },
      });

      return asset;
    });
  }

  async listPublishedCourses(organizationId: string) {
    return this.prisma.course.findMany({
      where: { organizationId, status: CourseStatus.PUBLISHED },
      include: {
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
  }
}
