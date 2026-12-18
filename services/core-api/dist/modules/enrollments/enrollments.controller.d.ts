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
            description: string;
            slug: string;
            title: string;
        };
        certificate: {
            verificationHash: string;
            issuedAt: Date;
        } | null;
    } & {
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        courseId: string;
        completedAt: Date | null;
        userId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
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
                    updatedAt: Date;
                    title: string;
                    sortOrder: number;
                    moduleId: string;
                    durationSeconds: number;
                    isPreview: boolean;
                }[];
                id: string;
                createdAt: Date;
                updatedAt: Date;
                courseId: string;
                title: string;
                sortOrder: number;
                unlockAfter: number;
            }[];
            id: string;
            organizationId: string;
            version: number;
            createdAt: Date;
            updatedAt: Date;
            description: string;
            status: import(".prisma/client").$Enums.CourseStatus;
            category: string;
            slug: string;
            title: string;
            instructorId: string;
            passingScore: number;
            priceCents: number;
            currency: string;
        };
        lessonProgress: {
            id: string;
            updatedAt: Date;
            isCompleted: boolean;
            enrollmentId: string;
            completedAt: Date | null;
            lessonId: string;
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
        courseId: string;
        completedAt: Date | null;
        userId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    enroll(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
        id: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        courseId: string;
        completedAt: Date | null;
        userId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    heartbeat(req: {
        user: AuthUser;
    }, enrollmentId: string, lessonId: string, dto: HeartbeatDto): Promise<{
        progress: {
            id: string;
            updatedAt: Date;
            isCompleted: boolean;
            enrollmentId: string;
            completedAt: Date | null;
            lessonId: string;
            watchedSeconds: number;
        };
        progressPct: number;
        isCourseCompleted: boolean;
    }>;
}
export {};
