import { CourseStatus, Role } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
export declare class CoursesService {
    private readonly prisma;
    private readonly s3;
    private readonly redis;
    constructor(prisma: PrismaService, s3: S3StorageService, redis: RedisService);
    createCourse(organizationId: string, instructorId: string, dto: {
        title: string;
        slug: string;
        description: string;
        passingScore?: number;
        priceCents?: number;
        currency?: string;
        category?: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>;
    updateCourse(organizationId: string, courseId: string, dto: {
        title?: string;
        description?: string;
        passingScore?: number;
        priceCents?: number;
        currency?: string;
        category?: string;
        version?: number;
    }): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>;
    addModule(organizationId: string, courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        id: string;
        createdAt: Date;
        courseId: string;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        unlockAfter: number;
    }>;
    addLesson(organizationId: string, moduleId: string, dto: {
        title: string;
        sortOrder: number;
        durationSeconds?: number;
        isPreview?: boolean;
    }): Promise<{
        id: string;
        createdAt: Date;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        moduleId: string;
    }>;
    registerMediaAsset(organizationId: string, lessonId: string, s3RawKey: string): Promise<{
        id: string;
        createdAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
        updatedAt: Date;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
        lessonId: string;
    }>;
    listPublishedCourses(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                title: string;
                updatedAt: Date;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                moduleId: string;
            }[];
        } & {
            id: string;
            createdAt: Date;
            courseId: string;
            title: string;
            updatedAt: Date;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>>;
    resolvePublicOrganizationId(orgSlug?: string): Promise<string>;
    getPublicCourseByIdOrSlug(organizationId: string, idOrSlug: string): Promise<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                title: string;
                updatedAt: Date;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                moduleId: string;
            }[];
        } & {
            id: string;
            createdAt: Date;
            courseId: string;
            title: string;
            updatedAt: Date;
            sortOrder: number;
            unlockAfter: number;
        })[];
        _count: {
            modules: number;
            enrollments: number;
        };
    } & {
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>;
    getCourseById(organizationId: string, courseId: string): Promise<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                title: string;
                updatedAt: Date;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                moduleId: string;
            }[];
        } & {
            id: string;
            createdAt: Date;
            courseId: string;
            title: string;
            updatedAt: Date;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>;
    updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }>;
    searchCourses(organizationId: string, query: string): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        currency: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        category: string;
        version: number;
        updatedAt: Date;
    }[]>;
    createPresignedUpload(organizationId: string, ownerUserId: string, lessonId: string, filename: string, contentType: string): Promise<{
        s3RawKey: string;
        bucket: string;
        contentType: string;
        uploadUrl: string;
        expiresInSeconds: number;
    }>;
    getLessonPlayback(organizationId: string, userId: string, role: Role, lessonId: string): Promise<{
        mediaAssetId: string;
        status: import(".prisma/client").$Enums.MediaStatus;
        hlsManifestUrl: string | null;
        vttUrl: string | null;
    }>;
    reorderModules(organizationId: string, courseId: string, moduleIds: string[]): Promise<{
        ok: boolean;
    }>;
    reorderLessons(organizationId: string, moduleId: string, lessonIds: string[]): Promise<{
        ok: boolean;
    }>;
    updateModule(organizationId: string, moduleId: string, dto: Partial<{
        title: string;
        sortOrder: number;
        unlockAfter: number;
    }>): Promise<{
        id: string;
        createdAt: Date;
        courseId: string;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        unlockAfter: number;
    }>;
    deleteModule(organizationId: string, moduleId: string): Promise<{
        deleted: boolean;
    }>;
    updateLesson(organizationId: string, lessonId: string, dto: Partial<{
        title: string;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
    }>): Promise<{
        id: string;
        createdAt: Date;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        moduleId: string;
    }>;
    deleteLesson(organizationId: string, lessonId: string): Promise<{
        deleted: boolean;
    }>;
}
