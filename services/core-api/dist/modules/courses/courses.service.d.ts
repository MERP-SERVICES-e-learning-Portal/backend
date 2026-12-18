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
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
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
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
    }>;
    addModule(organizationId: string, courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        courseId: string;
        title: string;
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
        updatedAt: Date;
        title: string;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    registerMediaAsset(organizationId: string, lessonId: string, s3RawKey: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
        lessonId: string;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    listPublishedCourses(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        _count: {
            modules: number;
            enrollments: number;
        };
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                title: string;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
            title: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
    }>>;
    resolvePublicOrganizationId(orgSlug?: string): Promise<string>;
    listPublicCatalog(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        _count: {
            modules: number;
            enrollments: number;
        };
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                title: string;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
            title: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
    }>>;
    getPublicCourseByIdOrSlug(organizationId: string, idOrSlug: string): Promise<{
        _count: {
            modules: number;
            enrollments: number;
        };
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                updatedAt: Date;
                title: string;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
            title: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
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
                updatedAt: Date;
                title: string;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
            title: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
    }>;
    updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus, actorRole?: Role): Promise<{
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
    }>;
    searchCourses(organizationId: string, query: string): Promise<{
        id: string;
        organizationId: string;
        version: number;
        createdAt: Date;
        updatedAt: Date;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        category: string;
        slug: string;
        title: string;
        instructorId: string;
        passingScore: number;
        priceCents: number;
        currency: string;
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
        url: string | null;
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
        updatedAt: Date;
        courseId: string;
        title: string;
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
        updatedAt: Date;
        title: string;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    deleteLesson(organizationId: string, lessonId: string): Promise<{
        deleted: boolean;
    }>;
}
