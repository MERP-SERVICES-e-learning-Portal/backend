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
            assessmentId: string;
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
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
        updatedAt: Date;
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    }>;
    listCourseAssessmentsForStudent(organizationId: string, courseId: string): Promise<{
        id: string;
        createdAt: Date;
        title: string;
        lesson: {
            id: string;
            title: string;
        };
        type: import(".prisma/client").$Enums.AssessmentType;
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
            courseId: string;
            completedAt: Date | null;
            userId: string;
            progressPct: number;
            engagementTier: number;
            engagementRisk: import(".prisma/client").$Enums.EngagementRisk;
            enrolledAt: Date;
            lastActivityAt: Date;
            lastNudgedAt: Date | null;
        };
        grade: {
            id: string;
            feedback: string | null;
            submissionId: string;
            score: number;
            maxScore: number;
            passed: boolean;
            gradedByAi: boolean;
            gradedAt: Date;
        } | null;
    } & {
        id: string;
        status: import(".prisma/client").$Enums.SubmissionStatus;
        enrollmentId: string;
        submittedAt: Date;
        assessmentId: string;
        answersJson: Prisma.JsonValue;
    })[]>;
    listCourseAssessments(organizationId: string, courseId: string): Promise<({
        _count: {
            submissions: number;
            questions: number;
        };
        lesson: {
            id: string;
            title: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    })[]>;
    aiGenerateQuizForLesson(organizationId: string, lessonId: string, numQuestions?: number): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            assessmentId: string;
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    }>;
    submitAssessment(userId: string, enrollmentId: string, assessmentId: string, answers: Record<string, string>): Promise<{
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            enrollmentId: string;
            submittedAt: Date;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
        };
        grade: {
            id: string;
            feedback: string | null;
            submissionId: string;
            score: number;
            maxScore: number;
            passed: boolean;
            gradedByAi: boolean;
            gradedAt: Date;
        };
    } | {
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            enrollmentId: string;
            submittedAt: Date;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
        };
        status: string;
    }>;
}
