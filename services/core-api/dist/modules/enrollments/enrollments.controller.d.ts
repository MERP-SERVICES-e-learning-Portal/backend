import { AuthUser } from '../../common/guards/auth.guard';
import { EnrollmentsService } from './enrollments.service';
declare class HeartbeatDto {
    watchedSeconds: number;
    completed?: boolean;
}
export declare class EnrollmentsController {
    private readonly enrollmentsService;
    constructor(enrollmentsService: EnrollmentsService);
    listMine(req: {
        user: AuthUser;
    }): Promise<({
        course: {
            id: string;
            title: string;
            slug: string;
            description: string;
        };
        certificate: {
            verificationHash: string;
            issuedAt: Date;
        } | null;
    } & {
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    })[]>;
    getDetail(req: {
        user: AuthUser;
    }, enrollmentId: string): Promise<{
        course: {
            modules: {
                isUnlocked: boolean;
                unlocksInDays: number;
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
                id: string;
                createdAt: Date;
                courseId: string;
                title: string;
                updatedAt: Date;
                sortOrder: number;
                unlockAfter: number;
            }[];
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
        };
        lessonProgress: {
            id: string;
            enrollmentId: string;
            updatedAt: Date;
            lessonId: string;
            completedAt: Date | null;
            isCompleted: boolean;
            watchedSeconds: number;
        }[];
        certificate: {
            id: string;
            enrollmentId: string;
            verificationHash: string;
            pdfS3Key: string;
            issuedAt: Date;
        } | null;
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    enroll(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    heartbeat(req: {
        user: AuthUser;
    }, enrollmentId: string, lessonId: string, dto: HeartbeatDto): Promise<{
        progress: {
            id: string;
            enrollmentId: string;
            updatedAt: Date;
            lessonId: string;
            completedAt: Date | null;
            isCompleted: boolean;
            watchedSeconds: number;
        };
        progressPct: number;
        isCourseCompleted: boolean;
    }>;
}
export {};
