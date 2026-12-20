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
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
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
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    addModule(organizationId: string, courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        title: string;
        sortOrder: number;
        unlockAfter: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        courseId: string;
    }>;
    addLesson(organizationId: string, moduleId: string, dto: {
        title: string;
        sortOrder: number;
        durationSeconds?: number;
        isPreview?: boolean;
    }): Promise<{
        title: string;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        moduleId: string;
    }>;
    registerMediaAsset(organizationId: string, lessonId: string, s3RawKey: string): Promise<{
        s3RawKey: string;
        status: import(".prisma/client").$Enums.MediaStatus;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        lessonId: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    listPublishedCourses(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                title: string;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                moduleId: string;
            }[];
        } & {
            title: string;
            sortOrder: number;
            unlockAfter: number;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
        })[];
        _count: {
            modules: number;
            enrollments: number;
        };
    } & {
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>>;
    resolvePublicOrganizationId(orgSlug?: string): Promise<string>;
    listPublicCatalog(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                title: string;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                moduleId: string;
            }[];
        } & {
            title: string;
            sortOrder: number;
            unlockAfter: number;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
        })[];
        _count: {
            modules: number;
            enrollments: number;
        };
    } & {
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>>;
    getPublicCourseByIdOrSlug(organizationId: string, idOrSlug: string): Promise<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                title: string;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                moduleId: string;
            }[];
        } & {
            title: string;
            sortOrder: number;
            unlockAfter: number;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
        })[];
        _count: {
            modules: number;
            enrollments: number;
        };
    } & {
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    getCourseById(organizationId: string, courseId: string): Promise<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                title: string;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                moduleId: string;
            }[];
        } & {
            title: string;
            sortOrder: number;
            unlockAfter: number;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            courseId: string;
        })[];
    } & {
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus, actorRole?: Role): Promise<{
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    searchCourses(organizationId: string, query: string): Promise<{
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
        status: import(".prisma/client").$Enums.CourseStatus;
        id: string;
        organizationId: string;
        instructorId: string;
        createdAt: Date;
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
        title: string;
        sortOrder: number;
        unlockAfter: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        courseId: string;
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
        title: string;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        moduleId: string;
    }>;
    deleteLesson(organizationId: string, lessonId: string): Promise<{
        deleted: boolean;
    }>;
    askLessonTutor(organizationId: string, userId: string, courseId: string, question: string): Promise<{
        answer: string;
        citations?: unknown[];
    }>;
}
