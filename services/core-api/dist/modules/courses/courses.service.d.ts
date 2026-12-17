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
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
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
        id: string;
        organizationId: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        version: number;
    }>;
    addModule(organizationId: string, courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        title: string;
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
        status: import(".prisma/client").$Enums.MediaStatus;
        createdAt: Date;
        updatedAt: Date;
        lessonId: string;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    listPublishedCourses(organizationId: string, page?: number, limit?: number): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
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
            title: string;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        version: number;
    }>>;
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
            title: string;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        organizationId: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        version: number;
    }>;
    updateCourseStatus(organizationId: string, courseId: string, status: CourseStatus): Promise<{
        id: string;
        organizationId: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        version: number;
    }>;
    searchCourses(organizationId: string, query: string): Promise<{
        id: string;
        organizationId: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        updatedAt: Date;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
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
        hlsManifestUrl: string | null;
        vttUrl: string | null;
    }>;
}
