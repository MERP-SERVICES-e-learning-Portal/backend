import { PrismaService } from '../../common/prisma/prisma.service';
export declare class EnrollmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    enroll(organizationId: string, userId: string, courseId: string): Promise<{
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
    getEnrollmentDetail(userId: string, enrollmentId: string): Promise<{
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
    recordProgress(userId: string, enrollmentId: string, lessonId: string, watchedSeconds: number, completed?: boolean): Promise<{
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
