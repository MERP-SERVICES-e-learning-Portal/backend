import { AuthUser } from '../../common/guards/auth.guard';
import { CoursesService } from './courses.service';
declare class CreateCourseDto {
    title: string;
    slug: string;
    description: string;
    passingScore?: number;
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
export declare class CoursesController {
    private readonly coursesService;
    constructor(coursesService: CoursesService);
    listPublished(req: {
        user: AuthUser;
    }): Promise<({
        modules: ({
            lessons: {
                id: string;
                title: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                durationSeconds: number;
                isPreview: boolean;
                moduleId: string;
            }[];
        } & {
            id: string;
            title: string;
            createdAt: Date;
            updatedAt: Date;
            sortOrder: number;
            courseId: string;
            unlockAfter: number;
        })[];
    } & {
        id: string;
        title: string;
        passingScore: number;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.CourseStatus;
        slug: string;
        organizationId: string;
        instructorId: string;
        description: string;
    })[]>;
    createCourse(req: {
        user: AuthUser;
    }, dto: CreateCourseDto): Promise<{
        id: string;
        title: string;
        passingScore: number;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.CourseStatus;
        slug: string;
        organizationId: string;
        instructorId: string;
        description: string;
    }>;
    addModule(courseId: string, dto: CreateModuleDto): Promise<{
        id: string;
        title: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
        unlockAfter: number;
    }>;
    addLesson(moduleId: string, dto: CreateLessonDto): Promise<{
        id: string;
        title: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        moduleId: string;
    }>;
    registerMedia(lessonId: string, dto: RegisterMediaDto): Promise<{
        id: string;
        lessonId: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
}
export {};
