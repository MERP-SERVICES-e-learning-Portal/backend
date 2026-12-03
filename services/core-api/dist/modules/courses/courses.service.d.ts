import { PrismaService } from '../../common/prisma/prisma.service';
export declare class CoursesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createCourse(organizationId: string, instructorId: string, dto: {
        title: string;
        slug: string;
        description: string;
        passingScore?: number;
    }): Promise<{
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
    addModule(courseId: string, dto: {
        title: string;
        sortOrder: number;
        unlockAfter?: number;
    }): Promise<{
        id: string;
        title: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        courseId: string;
        unlockAfter: number;
    }>;
    addLesson(moduleId: string, dto: {
        title: string;
        sortOrder: number;
        durationSeconds?: number;
        isPreview?: boolean;
    }): Promise<{
        id: string;
        title: string;
        createdAt: Date;
        updatedAt: Date;
        sortOrder: number;
        durationSeconds: number;
        isPreview: boolean;
        moduleId: string;
    }>;
    registerMediaAsset(lessonId: string, s3RawKey: string): Promise<{
        id: string;
        lessonId: string;
        createdAt: Date;
        updatedAt: Date;
        status: import(".prisma/client").$Enums.MediaStatus;
        s3RawKey: string;
        hlsManifest: string | null;
        vttKey: string | null;
    }>;
    listPublishedCourses(organizationId: string): Promise<({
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
}
