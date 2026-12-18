import { PrismaService } from '../../common/prisma/prisma.service';
export declare class EnrollmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    enroll(organizationId: string, userId: string, courseId: string): Promise<{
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
    listMyEnrollments(userId: string): Promise<({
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
    getEnrollmentDetail(userId: string, enrollmentId: string): Promise<{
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
    recordProgress(userId: string, enrollmentId: string, lessonId: string, watchedSeconds: number, completed?: boolean): Promise<{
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
