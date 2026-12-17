import { CourseStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser } from '../../common/guards/auth.guard';
import { CoursesService } from './courses.service';
declare class CreateCourseDto {
    title: string;
    slug: string;
    description: string;
    passingScore?: number;
    priceCents?: number;
    currency?: string;
    category?: string;
}
declare class UpdateCourseDto {
    title?: string;
    description?: string;
    passingScore?: number;
    priceCents?: number;
    currency?: string;
    category?: string;
    version?: number;
}
declare class CreateModuleDto {
    title: string;
    sortOrder: number;
    unlockAfter?: number;
}
declare class CreateLessonDto {
    title: string;
    sortOrder: number;
    durationSeconds?: number;
    isPreview?: boolean;
}
declare class RegisterMediaDto {
    s3RawKey: string;
}
declare class UpdateCourseStatusDto {
    status: CourseStatus;
}
declare class PresignUploadDto {
    filename: string;
    contentType: string;
}
export declare class CoursesController {
    private readonly coursesService;
    constructor(coursesService: CoursesService);
    listPublished(req: {
        user: AuthUser;
    }, query: PaginationQueryDto): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
        modules: ({
            lessons: {
                id: string;
                createdAt: Date;
                title: string;
                updatedAt: Date;
                sortOrder: number;
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            title: string;
            updatedAt: Date;
            courseId: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>>;
    search(req: {
        user: AuthUser;
    }, q?: string): Promise<{
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }[]>;
    getById(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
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
                moduleId: string;
                durationSeconds: number;
                isPreview: boolean;
            }[];
        } & {
            id: string;
            createdAt: Date;
            title: string;
            updatedAt: Date;
            courseId: string;
            sortOrder: number;
            unlockAfter: number;
        })[];
    } & {
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>;
    createCourse(req: {
        user: AuthUser;
    }, dto: CreateCourseDto): Promise<{
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>;
    updateCourse(req: {
        user: AuthUser;
    }, courseId: string, dto: UpdateCourseDto): Promise<{
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>;
    updateStatus(req: {
        user: AuthUser;
    }, courseId: string, dto: UpdateCourseStatusDto): Promise<{
        version: number;
        id: string;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        createdAt: Date;
        organizationId: string;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>;
    addModule(req: {
        user: AuthUser;
    }, courseId: string, dto: CreateModuleDto): Promise<{
        id: string;
        createdAt: Date;
        title: string;
        updatedAt: Date;
        courseId: string;
        sortOrder: number;
        unlockAfter: number;
    }>;
    addLesson(req: {
        user: AuthUser;
    }, moduleId: string, dto: CreateLessonDto): Promise<{
        id: string;
        createdAt: Date;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    presignUpload(req: {
        user: AuthUser;
    }, lessonId: string, dto: PresignUploadDto): Promise<{
        s3RawKey: string;
        bucket: string;
        contentType: string;
        uploadUrl: string;
        expiresInSeconds: number;
    }>;
    registerMedia(req: {
        user: AuthUser;
    }, lessonId: string, dto: RegisterMediaDto): Promise<{
        id: string;
        status: import(".prisma/client").$Enums.MediaStatus;
        createdAt: Date;
        updatedAt: Date;
        lessonId: string;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    playback(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        mediaAssetId: string;
        status: import(".prisma/client").$Enums.MediaStatus;
        hlsManifestUrl: string | null;
        vttUrl: string | null;
    }>;
}
export {};
