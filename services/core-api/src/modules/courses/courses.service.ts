import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CourseStatus, OutboxStatus, Role, StorageZone } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
    private readonly redis: RedisService,
  ) {}

  async createCourse(
    organizationId: string,
    instructorId: string,
    dto: {
      title: string;
      slug: string;
      description: string;
      passingScore?: number;
      priceCents?: number;
      currency?: string;
      category?: string;
    },
  ) {
    return this.prisma.course.create({
      data: {
        organizationId,
        instructorId,
        title: dto.title,
        slug: dto.slug,
        description: dto.description,
        passingScore: dto.passingScore ?? 70,
        priceCents: dto.priceCents ?? 0,
        currency: dto.currency ?? 'USD',
        category: dto.category ?? 'Engineering',
        status: CourseStatus.DRAFT,
      },
    });
  }

  async updateCourse(
    organizationId: string,
    courseId: string,
    dto: {
      title?: string;
      description?: string;
      passingScore?: number;
      priceCents?: number;
      currency?: string;
      category?: string;
      version?: number;
    },
  ) {
    const existing = await this.prisma.course.findFirst({ where: { id: courseId, organizationId } });
    if (!existing) throw new NotFoundException('Course not found');

    if (dto.version !== undefined) {
      const updated = await this.prisma.course.updateMany({
        where: { id: courseId, organizationId, version: dto.version },
        data: {
          title: dto.title,
          description: dto.description,
          passingScore: dto.passingScore,
          priceCents: dto.priceCents,
          currency: dto.currency,
          category: dto.category,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw new ConflictException('Course was modified concurrently; please refresh.');
      }
      await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
      await this.redis.invalidatePrefix(`cache:dashboard:${organizationId}`);
      return this.prisma.course.findUniqueOrThrow({ where: { id: courseId } });
    }

    const saved = await this.prisma.course.update({
      where: { id: courseId },
      data: {
        title: dto.title,
        description: dto.description,
        passingScore: dto.passingScore,
        priceCents: dto.priceCents,
        currency: dto.currency,
        category: dto.category,
        version: { increment: 1 },
      },
    });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    await this.redis.invalidatePrefix(`cache:dashboard:${organizationId}`);
    return saved;
  }

  async addModule(
    organizationId: string,
    courseId: string,
    dto: { title: string; sortOrder: number; unlockAfter?: number },
  ) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, organizationId } });
    if (!course) throw new NotFoundException('Course not found');

    const created = await this.prisma.module.create({
      data: {
        courseId,
        title: dto.title,
        sortOrder: dto.sortOrder,
        unlockAfter: dto.unlockAfter ?? 0,
      },
    });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    await this.redis.invalidatePrefix(`cache:dashboard:${organizationId}`);
    return created;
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

    const created = await this.prisma.lesson.create({
      data: {
        moduleId,
        title: dto.title,
        sortOrder: dto.sortOrder,
        durationSeconds: dto.durationSeconds ?? 0,
        isPreview: dto.isPreview ?? false,
      },
    });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    await this.redis.invalidatePrefix(`cache:dashboard:${organizationId}`);
    return created;
  }

  /** Registers an uploaded media asset and atomically emits a Transactional Outbox event. */
  async registerMediaAsset(organizationId: string, lessonId: string, s3RawKey: string) {
    if (!s3RawKey.startsWith(`raw-media/${organizationId}/`)) {
      throw new ForbiddenException('Invalid media storage key for organization');
    }
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { organizationId } } },
    });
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

  async listPublishedCourses(organizationId: string, page = 1, limit = 20) {
    return this.redis.getOrSetJson(
      `cache:courses:pub:${organizationId}:${page}:${limit}`,
      60,
      async () => {
        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
          this.prisma.course.findMany({
            where: { organizationId, status: CourseStatus.PUBLISHED },
            include: {
              instructor: { select: { id: true, fullName: true } },
              modules: {
                orderBy: { sortOrder: 'asc' },
                include: { lessons: { orderBy: { sortOrder: 'asc' } } },
              },
              _count: { select: { enrollments: true, modules: true } },
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
          this.prisma.course.count({ where: { organizationId, status: CourseStatus.PUBLISHED } }),
        ]);
        return buildPaginatedResult(items, total, page, limit);
      },
    );
  }

  async resolvePublicOrganizationId(orgSlug = 'merp-academy'): Promise<string> {
    const org = await this.prisma.organization.findFirst({
      where: { slug: orgSlug, isActive: true },
      select: { id: true },
    });
    if (org) return org.id;

    const fallback = await this.prisma.organization.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!fallback) throw new NotFoundException('Active organization not found');
    return fallback.id;
  }

  async listPublicCatalog(organizationId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const where = {
      organizationId,
      status: { in: [CourseStatus.PUBLISHED, CourseStatus.COMING_SOON] },
    };
    const [items, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: {
          instructor: { select: { id: true, fullName: true } },
          modules: {
            orderBy: { sortOrder: 'asc' },
            include: { lessons: { orderBy: { sortOrder: 'asc' } } },
          },
          _count: { select: { enrollments: true, modules: true } },
        },
        orderBy: [{ status: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.course.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async getPublicCourseByIdOrSlug(organizationId: string, idOrSlug: string) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const course = await this.prisma.course.findFirst({
      where: {
        organizationId,
        status: { in: [CourseStatus.PUBLISHED, CourseStatus.COMING_SOON] },
        ...(isUuid ? { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } : { slug: idOrSlug }),
      },
      include: {
        instructor: { select: { id: true, fullName: true } },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: { lessons: { orderBy: { sortOrder: 'asc' } } },
        },
        _count: { select: { enrollments: true, modules: true } },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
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

  async updateCourseStatus(
    organizationId: string,
    courseId: string,
    status: CourseStatus,
    actorRole?: Role,
  ) {
    const existing = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId },
    });
    if (!existing) throw new NotFoundException('Course not found');

    if (
      (status === CourseStatus.PUBLISHED || status === CourseStatus.ARCHIVED) &&
      actorRole !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        `Direct transition to ${status} requires Super Admin approval. Submit a governance request instead.`,
      );
    }

    const updated = await this.prisma.course.update({
      where: { id: courseId },
      data: { status, version: { increment: 1 } },
    });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    await this.redis.invalidatePrefix(`cache:dashboard:${organizationId}`);
    return updated;
  }

  async searchCourses(organizationId: string, query: string) {
    return this.prisma.course.findMany({
      where: {
        organizationId,
        status: CourseStatus.PUBLISHED,
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
          { category: { contains: query, mode: 'insensitive' } },
          { slug: { contains: query, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }

  async createPresignedUpload(
    organizationId: string,
    ownerUserId: string,
    lessonId: string,
    filename: string,
    contentType: string,
  ) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { organizationId } } },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');

    const presigned = await this.s3.createPresignedUpload({
      organizationId,
      ownerUserId,
      zone: StorageZone.RAW_MEDIA,
      filename,
      mimeType: contentType,
    });

    return {
      s3RawKey: presigned.objectKey,
      bucket: presigned.bucket,
      contentType,
      uploadUrl: presigned.uploadUrl,
      expiresInSeconds: presigned.expiresInSeconds,
    };
  }

  async getLessonPlayback(
    organizationId: string,
    userId: string,
    role: Role,
    lessonId: string,
  ) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { organizationId } } },
      include: { module: true },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');

    if (role === Role.STUDENT && !lesson.isPreview) {
      const [enrolled, activeSub, activeSeat] = await Promise.all([
        this.prisma.enrollment.findUnique({
          where: { userId_courseId: { userId, courseId: lesson.module.courseId } },
          select: { id: true },
        }),
        this.prisma.userSubscription.findFirst({
          where: {
            organizationId,
            userId,
            status: 'ACTIVE',
            currentPeriodEnd: { gt: new Date() },
          },
          select: { id: true },
        }),
        this.prisma.teamSeatInvite.findFirst({
          where: {
            acceptedByUserId: userId,
            status: 'ACCEPTED',
            license: {
              organizationId,
              status: 'PAID',
              OR: [{ courseId: null }, { courseId: lesson.module.courseId }],
            },
          },
          select: { id: true },
        }),
      ]);
      if (!enrolled && !activeSub && !activeSeat) {
        throw new ForbiddenException('Enrollment, All-Access Pass, or Team Seat required to stream this lesson');
      }
    }

    const asset = await this.prisma.mediaAsset.findFirst({
      where: { lessonId },
      orderBy: { createdAt: 'desc' },
    });
    if (!asset) throw new NotFoundException('No media asset found for this lesson');
    const hlsManifestUrl = asset.hlsManifest
      ? await this.s3.createPresignedDownload(asset.hlsManifest, 300)
      : null;
    const rawPlaybackUrl =
      !hlsManifestUrl && asset.s3RawKey
        ? await this.s3.createPresignedDownload(asset.s3RawKey, 300)
        : null;
    return {
      mediaAssetId: asset.id,
      status: asset.status,
      url: hlsManifestUrl ?? rawPlaybackUrl,
      hlsManifestUrl,
      vttUrl: asset.vttKey ? await this.s3.createPresignedDownload(asset.vttKey, 300) : null,
    };
  }

  async reorderModules(organizationId: string, courseId: string, moduleIds: string[]) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, organizationId } });
    if (!course) throw new NotFoundException('Course not found');
    await this.prisma.$transaction(
      moduleIds.map((id, idx) =>
        this.prisma.module.updateMany({
          where: { id, courseId },
          data: { sortOrder: idx + 1 },
        }),
      ),
    );
    return { ok: true };
  }

  async reorderLessons(organizationId: string, moduleId: string, lessonIds: string[]) {
    const mod = await this.prisma.module.findFirst({
      where: { id: moduleId, course: { organizationId } },
    });
    if (!mod) throw new NotFoundException('Module not found');
    await this.prisma.$transaction(
      lessonIds.map((id, idx) =>
        this.prisma.lesson.updateMany({
          where: { id, moduleId },
          data: { sortOrder: idx + 1 },
        }),
      ),
    );
    return { ok: true };
  }

  async updateModule(
    organizationId: string,
    moduleId: string,
    dto: Partial<{ title: string; sortOrder: number; unlockAfter: number }>,
  ) {
    const mod = await this.prisma.module.findFirst({
      where: { id: moduleId, course: { organizationId } },
    });
    if (!mod) throw new NotFoundException('Module not found');
    return this.prisma.module.update({ where: { id: moduleId }, data: dto });
  }

  async deleteModule(organizationId: string, moduleId: string) {
    const mod = await this.prisma.module.findFirst({
      where: { id: moduleId, course: { organizationId } },
      include: { lessons: { select: { id: true } } },
    });
    if (!mod) throw new NotFoundException('Module not found');

    const lessonIds = mod.lessons.map((l) => l.id);
    if (lessonIds.length > 0) {
      const [progressCount, submissionCount] = await Promise.all([
        this.prisma.lessonProgress.count({ where: { lessonId: { in: lessonIds } } }),
        this.prisma.submission.count({
          where: { assessment: { lessonId: { in: lessonIds } } },
        }),
      ]);
      if (progressCount > 0 || submissionCount > 0) {
        throw new ConflictException(
          'Cannot delete module with active student progress or assessment submissions; archive the course instead.',
        );
      }
    }

    await this.prisma.module.delete({ where: { id: moduleId } });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    return { deleted: true };
  }

  async updateLesson(
    organizationId: string,
    lessonId: string,
    dto: Partial<{ title: string; sortOrder: number; durationSeconds: number; isPreview: boolean }>,
  ) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { organizationId } } },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return this.prisma.lesson.update({ where: { id: lessonId }, data: dto });
  }

  async deleteLesson(organizationId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, module: { course: { organizationId } } },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');

    const [progressCount, submissionCount] = await Promise.all([
      this.prisma.lessonProgress.count({ where: { lessonId } }),
      this.prisma.submission.count({ where: { assessment: { lessonId } } }),
    ]);
    if (progressCount > 0 || submissionCount > 0) {
      throw new ConflictException(
        'Cannot delete lesson with active student progress or assessment submissions; archive the course instead.',
      );
    }

    await this.prisma.lesson.delete({ where: { id: lessonId } });
    await this.redis.invalidatePrefix(`cache:courses:pub:${organizationId}`);
    return { deleted: true };
  }

  async askLessonTutor(
    organizationId: string,
    userId: string,
    courseId: string,
    question: string,
  ) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId, status: CourseStatus.PUBLISHED },
      select: { id: true, title: true },
    });
    if (!course) throw new NotFoundException('Published course not found');

    const [enrolled, activeSub, activeSeat] = await Promise.all([
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: { id: true },
      }),
      this.prisma.userSubscription.findFirst({
        where: {
          organizationId,
          userId,
          status: 'ACTIVE',
          currentPeriodEnd: { gt: new Date() },
        },
        select: { id: true },
      }),
      this.prisma.teamSeatInvite.findFirst({
        where: {
          acceptedByUserId: userId,
          status: 'ACCEPTED',
          license: {
            organizationId,
            status: 'PAID',
            OR: [{ courseId: null }, { courseId }],
          },
        },
        select: { id: true },
      }),
    ]);
    if (!enrolled && !activeSub && !activeSeat) {
      throw new ForbiddenException('Active enrollment, All-Access Pass, or Team Seat required to use the AI Tutor');
    }

    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
    try {
      const res = await fetch(`${aiUrl}/ai/tutor/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Api-Key': aiSecret,
        },
        body: JSON.stringify({
          course_id: courseId,
          question,
          top_k: 5,
        }),
      });
      if (!res.ok) {
        return {
          answer: `AI Tutor is temporarily unavailable (HTTP ${res.status}). Review the lesson notes for "${course.title}".`,
          citations: [],
        };
      }
      return (await res.json()) as { answer: string; citations?: unknown[] };
    } catch {
      return {
        answer: `AI Tutor could not be reached right now. Review the lesson notes for "${course.title}" and try again shortly.`,
        citations: [],
      };
    }
  }
}
