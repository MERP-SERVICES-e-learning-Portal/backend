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
        passingScore: number;
        type: import(".prisma/client").$Enums.AssessmentType;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    }>;
    getAssessmentForStudent(assessmentId: string): Promise<{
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
        passingScore: number;
        type: import(".prisma/client").$Enums.AssessmentType;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    }>;
    listSubmissions(organizationId: string, assessmentId: string): Promise<({
        enrollment: {
            user: {
                id: string;
                email: string;
                fullName: string;
            };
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
        passingScore: number;
        type: import(".prisma/client").$Enums.AssessmentType;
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
        passingScore: number;
        type: import(".prisma/client").$Enums.AssessmentType;
        lessonId: string;
        rubricJson: Prisma.JsonValue | null;
    }>;
    submitAssessment(userId: string, enrollmentId: string, assessmentId: string, answers: Record<string, string>): Promise<{
        submission: {
            id: string;
            enrollmentId: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            submittedAt: Date;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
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
            submittedAt: Date;
            assessmentId: string;
            answersJson: Prisma.JsonValue;
        };
        status: string;
    }>;
}
