import { PrismaService } from '../../common/prisma/prisma.service';
export declare class EnrollmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    enroll(organizationId: string, userId: string, courseId: string): Promise<{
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
    listMyEnrollments(userId: string): Promise<({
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
    recordProgress(userId: string, enrollmentId: string, lessonId: string, watchedSeconds: number, completed?: boolean): Promise<{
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
