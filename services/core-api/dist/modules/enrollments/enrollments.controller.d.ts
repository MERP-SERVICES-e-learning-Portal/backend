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
            title: string;
            id: string;
            slug: string;
            description: string;
        };
        certificate: {
            verificationHash: string;
            issuedAt: Date;
        } | null;
    } & {
        id: string;
        courseId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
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
                    title: string;
                    id: string;
                    createdAt: Date;
                    updatedAt: Date;
                    sortOrder: number;
                    moduleId: string;
                    durationSeconds: number;
                    isPreview: boolean;
                }[];
                title: string;
                id: string;
                createdAt: Date;
                updatedAt: Date;
                sortOrder: number;
                courseId: string;
                unlockAfter: number;
            }[];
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
        };
        lessonProgress: {
            lessonId: string;
            id: string;
            updatedAt: Date;
            enrollmentId: string;
            completedAt: Date | null;
            watchedSeconds: number;
            isCompleted: boolean;
        }[];
        certificate: {
            id: string;
            enrollmentId: string;
            verificationHash: string;
            pdfS3Key: string;
            issuedAt: Date;
        } | null;
        id: string;
        courseId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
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
        courseId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        userId: string;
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
            lessonId: string;
            id: string;
            updatedAt: Date;
            enrollmentId: string;
            completedAt: Date | null;
            watchedSeconds: number;
            isCompleted: boolean;
        };
        progressPct: number;
        isCourseCompleted: boolean;
    }>;
}
export {};
