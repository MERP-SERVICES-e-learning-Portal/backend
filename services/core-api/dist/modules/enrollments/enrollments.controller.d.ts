import { AuthUser } from '../../common/guards/auth.guard';
import { EnrollmentsService } from './enrollments.service';
declare class HeartbeatDto {
    watchedSeconds: number;
}
export declare class EnrollmentsController {
    private readonly enrollmentsService;
    constructor(enrollmentsService: EnrollmentsService);
    enroll(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
        courseId: string;
        progressPct: number;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
    }>;
    heartbeat(enrollmentId: string, lessonId: string, dto: HeartbeatDto): Promise<{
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
export {};
