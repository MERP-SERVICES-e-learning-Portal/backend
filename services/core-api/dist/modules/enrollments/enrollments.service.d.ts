import { PrismaService } from '../../common/prisma/prisma.service';
export declare class EnrollmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    enroll(userId: string, courseId: string): Promise<{
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
        courseId: string;
        progressPct: number;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
    }>;
    recordProgress(enrollmentId: string, lessonId: string, watchedSeconds: number): Promise<{
        progress: {
            isCompleted: boolean;
            id: string;
            lessonId: string;
            updatedAt: Date;
            enrollmentId: string;
            completedAt: Date | null;
            watchedSeconds: number;
        };
        progressPct: number;
        isCourseCompleted: boolean;
    }>;
}
