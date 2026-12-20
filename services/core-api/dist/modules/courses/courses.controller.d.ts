import { CourseStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser } from '../../common/guards/auth.guard';
import { IdentityProvisioningService } from '../auth/identity-provisioning.service';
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
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        id: string;
        createdAt: Date;
        organizationId: string;
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        id: string;
        createdAt: Date;
        organizationId: string;
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        id: string;
        createdAt: Date;
        organizationId: string;
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        id: string;
        createdAt: Date;
        organizationId: string;
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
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
        courseId: string;
        title: string;
        updatedAt: Date;
        sortOrder: number;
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
        id: string;
        createdAt: Date;
        courseId: string;
        title: string;
        updatedAt: Date;
        sortOrder: number;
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
        id: string;
        createdAt: Date;
        title: string;
        updatedAt: Date;
        sortOrder: number;
        moduleId: string;
        durationSeconds: number;
        isPreview: boolean;
    }>;
    updateLesson(req: {
        user: AuthUser;
    }, lessonId: string, dto: UpdateLessonDto): Promise<{
        id: string;
        createdAt: Date;
        title: string;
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
        id: string;
        createdAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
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
declare class OnboardStudentDto {
    firstName: string;
    lastName: string;
    email: string;
}
export declare class PublicCoursesController {
    private readonly coursesService;
    private readonly identityProvisioning;
    constructor(coursesService: CoursesService, identityProvisioning: IdentityProvisioningService);
    onboardStudent(courseId: string, dto: OnboardStudentDto, org?: string): Promise<{
        user: {
            id: string;
            lmsEmail: string;
            personalEmail: string;
            fullName: string;
            mustChangePassword: boolean;
        };
        enrollmentId: string;
        courseId: string;
        courseTitle: string;
        isNewAccount: boolean;
        lmsPortalUrl: string;
    }>;
    listPublic(query: PaginationQueryDto, org?: string): Promise<import("../../common/dto/pagination.dto").PaginatedResult<{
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
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>>;
    searchPublic(q?: string, org?: string): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }[]>;
    getPublic(idOrSlug: string, org?: string): Promise<{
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
        version: number;
        category: string;
        status: import(".prisma/client").$Enums.CourseStatus;
        instructorId: string;
        title: string;
        slug: string;
        description: string;
        passingScore: number;
        priceCents: number;
        currency: string;
        updatedAt: Date;
    }>;
}
export {};
