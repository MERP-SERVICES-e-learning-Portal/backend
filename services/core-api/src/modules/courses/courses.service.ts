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

  async addModule(
    organizationId: string,
    courseId: string,
    dto: { title: string; sortOrder: number; unlockAfter?: number },
  ) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, organizationId } });
    if (!course) throw new NotFoundException('Course not found');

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
    organizationId: string,
    moduleId: string,
    dto: { title: string; sortOrder: number; durationSeconds?: number; isPreview?: boolean },
  ) {
    const mod = await this.prisma.module.findFirst({
      where: { id: moduleId, course: { organizationId } },
    });
    if (!mod) throw new NotFoundException('Module not found');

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

  async getCourseById(organizationId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId },
      include: {
        instructor: { select: { id: true, fullName: true } },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus) {
    const existing = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId },
    });
    if (!existing) throw new NotFoundException('Course not found');

    return this.prisma.course.update({
      where: { id: courseId },
      data: { status },
    });
  }

  async searchCourses(organizationId: string, query: string) {
    return this.prisma.course.findMany({
      where: {
        organizationId,
        status: CourseStatus.PUBLISHED,
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }

  async createPresignedUpload(lessonId: string, filename: string, contentType: string) {
    const lesson = await this.prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) throw new NotFoundException('Lesson not found');

    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const s3RawKey = `raw/lessons/${lessonId}/${Date.now()}-${safeName}`;
    const endpoint = process.env.S3_ENDPOINT || 'http://localhost:9000';
    const bucket = process.env.S3_BUCKET || 'lms-media';

    return {
      s3RawKey,
      bucket,
      contentType,
      uploadUrl: `${endpoint}/${bucket}/${s3RawKey}`,
      expiresInSeconds: 900,
    };
  }

  async getLessonPlayback(lessonId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { lessonId },
      orderBy: { createdAt: 'desc' },
    });
    if (!asset) throw new NotFoundException('No media asset found for this lesson');
    return {
      mediaAssetId: asset.id,
      status: asset.status,
      hlsManifest: asset.hlsManifest,
      vttKey: asset.vttKey,
    };
  }
}
