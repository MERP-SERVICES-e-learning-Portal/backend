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
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
            id: string;
            sortOrder: number;
            assessmentId: string;
        }[];
    } & {
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    getAssessmentForStudent(organizationId: string, assessmentId: string): Promise<{
        questions: {
            prompt: string;
            optionsJson: Prisma.JsonValue;
            points: number;
            id: string;
            sortOrder: number;
        }[];
    } & {
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    listCourseAssessmentsForStudent(organizationId: string, courseId: string): Promise<{
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        questions: {
            prompt: string;
            optionsJson: Prisma.JsonValue;
            points: number;
            id: string;
            sortOrder: number;
        }[];
        lessonId: string;
        id: string;
        createdAt: Date;
        lesson: {
            title: string;
            id: string;
        };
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
        };
        grade: {
            id: string;
            score: number;
            maxScore: number;
            passed: boolean;
            feedback: string | null;
            gradedByAi: boolean;
            gradedAt: Date;
            submissionId: string;
        } | null;
    } & {
        id: string;
        status: import(".prisma/client").$Enums.SubmissionStatus;
        assessmentId: string;
        enrollmentId: string;
        answersJson: Prisma.JsonValue;
        submittedAt: Date;
    })[]>;
    listCourseAssessments(organizationId: string, courseId: string): Promise<({
        lesson: {
            title: string;
            id: string;
        };
        _count: {
            questions: number;
            submissions: number;
        };
    } & {
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    })[]>;
    aiGenerateQuizForLesson(organizationId: string, lessonId: string, numQuestions?: number): Promise<{
        questions: {
            prompt: string;
            optionsJson: Prisma.JsonValue | null;
            correctAnswer: string | null;
            points: number;
            id: string;
            sortOrder: number;
            assessmentId: string;
        }[];
    } & {
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        rubricJson: Prisma.JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    submitAssessment(userId: string, enrollmentId: string, assessmentId: string, answers: Record<string, string>): Promise<{
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            enrollmentId: string;
            answersJson: Prisma.JsonValue;
            submittedAt: Date;
        };
        grade: {
            id: string;
            score: number;
            maxScore: number;
            passed: boolean;
            feedback: string | null;
            gradedByAi: boolean;
            gradedAt: Date;
            submissionId: string;
        };
    } | {
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            enrollmentId: string;
            answersJson: Prisma.JsonValue;
            submittedAt: Date;
        };
        status: string;
    }>;
}
