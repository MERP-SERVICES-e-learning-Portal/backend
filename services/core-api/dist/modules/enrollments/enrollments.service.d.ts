import { PrismaService } from '../../common/prisma/prisma.service';
export declare class EnrollmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    enroll(organizationId: string, userId: string, courseId: string): Promise<{
        id: string;
        userId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    listMyEnrollments(userId: string): Promise<({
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
        userId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    })[]>;
    getEnrollmentDetail(userId: string, enrollmentId: string): Promise<{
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
                title: string;
                sortOrder: number;
                courseId: string;
                unlockAfter: number;
            }[];
            id: string;
            organizationId: string;
            category: string;
            status: import(".prisma/client").$Enums.CourseStatus;
            createdAt: Date;
            updatedAt: Date;
            instructorId: string;
            title: string;
            slug: string;
            description: string;
            passingScore: number;
            priceCents: number;
            currency: string;
            version: number;
        };
        certificate: {
            id: string;
            enrollmentId: string;
            verificationHash: string;
            pdfS3Key: string;
            issuedAt: Date;
        } | null;
        lessonProgress: {
            id: string;
            enrollmentId: string;
            updatedAt: Date;
            completedAt: Date | null;
            isCompleted: boolean;
            lessonId: string;
            watchedSeconds: number;
        }[];
        id: string;
        userId: string;
        status: import(".prisma/client").$Enums.EnrollmentStatus;
        courseId: string;
        progressPct: number;
        engagementTier: number;
        engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
        enrolledAt: Date;
        completedAt: Date | null;
        lastActivityAt: Date;
        lastNudgedAt: Date | null;
    }>;
    recordProgress(userId: string, enrollmentId: string, lessonId: string, watchedSeconds: number): Promise<{
        progress: {
            id: string;
            enrollmentId: string;
            updatedAt: Date;
            completedAt: Date | null;
            isCompleted: boolean;
            lessonId: string;
            watchedSeconds: number;
        };
        progressPct: number;
        isCourseCompleted: boolean;
    }>;
}
