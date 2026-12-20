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
declare class AskTutorDto {
    question: string;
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
declare class ReorderModulesDto {
    moduleIds: string[];
}
declare class ReorderLessonsDto {
    lessonIds: string[];
}
declare class UpdateModuleDto {
    title?: string;
    sortOrder?: number;
    unlockAfter?: number;
}
declare class UpdateLessonDto {
    title?: string;
    sortOrder?: number;
    durationSeconds?: number;
    isPreview?: boolean;
}
export declare class CoursesController {
    private readonly coursesService;
    constructor(coursesService: CoursesService);
    listPublished(req: {
        user: AuthUser;
    }, query: PaginationQueryDto): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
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
    search(req: {
        user: AuthUser;
    }, q?: string): Promise<{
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
    getById(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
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
    createCourse(req: {
        user: AuthUser;
    }, dto: CreateCourseDto): Promise<{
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
    updateCourse(req: {
        user: AuthUser;
    }, courseId: string, dto: UpdateCourseDto): Promise<{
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
    updateStatus(req: {
        user: AuthUser;
    }, courseId: string, dto: UpdateCourseStatusDto): Promise<{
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
    addModule(req: {
        user: AuthUser;
    }, courseId: string, dto: CreateModuleDto): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
        unlockAfter: number;
    }>;
    reorderModules(req: {
        user: AuthUser;
    }, courseId: string, dto: ReorderModulesDto): Promise<{
        ok: boolean;
    }>;
    updateModule(req: {
        user: AuthUser;
    }, moduleId: string, dto: UpdateModuleDto): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
        unlockAfter: number;
    }>;
    deleteModule(req: {
        user: AuthUser;
    }, moduleId: string): Promise<{
        deleted: boolean;
    }>;
    reorderLessons(req: {
        user: AuthUser;
    }, moduleId: string, dto: ReorderLessonsDto): Promise<{
        ok: boolean;
    }>;
    addLesson(req: {
        user: AuthUser;
    }, moduleId: string, dto: CreateLessonDto): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    updateLesson(req: {
        user: AuthUser;
    }, lessonId: string, dto: UpdateLessonDto): Promise<{
        title: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    deleteLesson(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        deleted: boolean;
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
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    playback(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        mediaAssetId: string;
        status: import(".prisma/client").$Enums.MediaStatus;
        url: string | null;
        hlsManifestUrl: string | null;
        vttUrl: string | null;
    }>;
    askTutor(req: {
        user: AuthUser;
    }, courseId: string, dto: AskTutorDto): Promise<{
        answer: string;
        citations?: unknown[];
    }>;
}
export declare class PublicCoursesController {
    private readonly coursesService;
    constructor(coursesService: CoursesService);
    listPublic(query: PaginationQueryDto, org?: string): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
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
    searchPublic(q?: string, org?: string): Promise<{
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
    getPublic(idOrSlug: string, org?: string): Promise<{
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
}
export {};
