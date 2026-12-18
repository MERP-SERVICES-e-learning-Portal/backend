import { AssessmentType, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
export declare class AssessmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createAssessment(organizationId: string, lessonId: string, dto: {
        title: string;
        type: AssessmentType;
        passingScore?: number;
        rubricJson?: Prisma.InputJsonValue;
        questions: Array<{
            prompt: string;
            optionsJson?: Prisma.InputJsonValue;
            correctAnswer?: string;
            points?: number;
        }>;
    }): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
            assessmentId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        updatedAt: Date;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
    }>;
    getAssessmentForStudent(organizationId: string, assessmentId: string): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: Prisma.JsonValue;
            points: number;
        }[];
    } & {
        id: string;
        createdAt: Date;
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        updatedAt: Date;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
    }>;
    listCourseAssessmentsForStudent(organizationId: string, courseId: string): Promise<{
        lesson: {
            id: string;
            title: string;
        };
        id: string;
        createdAt: Date;
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: Prisma.JsonValue;
            points: number;
        }[];
        lessonId: string;
    }[]>;
    listSubmissions(organizationId: string, assessmentId: string): Promise<({
        enrollment: {
            user: {
                id: string;
                email: string;
                fullName: string;
            };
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
        };
        grade: {
            id: string;
            submissionId: string;
            score: number;
            maxScore: number;
            passed: boolean;
            feedback: string | null;
            gradedByAi: boolean;
            gradedAt: Date;
        } | null;
    } & {
        id: string;
        enrollmentId: string;
        status: import(".prisma/client").$Enums.SubmissionStatus;
        assessmentId: string;
        answersJson: Prisma.JsonValue;
        submittedAt: Date;
    })[]>;
    listCourseAssessments(organizationId: string, courseId: string): Promise<({
        lesson: {
            id: string;
            title: string;
        };
        _count: {
            questions: number;
            submissions: number;
        };
    } & {
        id: string;
        createdAt: Date;
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        updatedAt: Date;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
    })[]>;
    aiGenerateQuizForLesson(organizationId: string, lessonId: string, numQuestions?: number): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
            assessmentId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        updatedAt: Date;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
    }>;
    submitAssessment(userId: string, enrollmentId: string, assessmentId: string, answers: Record<string, string>): Promise<{
        submission: {
            id: string;
            enrollmentId: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
            submittedAt: Date;
        };
        grade: {
            id: string;
            submissionId: string;
            score: number;
            maxScore: number;
            passed: boolean;
            feedback: string | null;
            gradedByAi: boolean;
            gradedAt: Date;
        };
    } | {
        submission: {
            id: string;
            enrollmentId: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
            submittedAt: Date;
        };
        status: string;
    }>;
}
