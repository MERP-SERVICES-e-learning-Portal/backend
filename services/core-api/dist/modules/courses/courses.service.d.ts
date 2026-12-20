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
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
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
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
    }>;
    addModule(organizationId: string, courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
        unlockAfter: number;
    }>;
    addLesson(organizationId: string, moduleId: string, dto: {
        title: string;
        sortOrder: number;
        durationSeconds?: number;
        isPreview?: boolean;
    }): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    registerMediaAsset(organizationId: string, lessonId: string, s3RawKey: string): Promise<{
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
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
                title: string;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            title: string;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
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
                title: string;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            title: string;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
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
                title: string;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            title: string;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
    }>;
    getCourseById(organizationId: string, courseId: string): Promise<{
        instructor: {
            id: string;
            fullName: string;
        };
        modules: ({
            lessons: {
                title: string;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            title: string;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
    }>;
    updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus, actorRole?: Role): Promise<{
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
    }>;
    searchCourses(organizationId: string, query: string): Promise<{
        title: string;
        passingScore: number;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        organizationId: string;
        instructorId: string;
        slug: string;
        description: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        priceCents: number;
        currency: string;
        category: string;
        version: number;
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
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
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
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    deleteLesson(organizationId: string, lessonId: string): Promise<{
        deleted: boolean;
    }>;
    askLessonTutor(organizationId: string, userId: string, courseId: string, question: string): Promise<{
        answer: string;
        citations?: unknown[];
    }>;
}
