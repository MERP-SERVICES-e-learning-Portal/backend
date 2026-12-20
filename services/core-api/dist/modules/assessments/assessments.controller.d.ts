import { AssessmentType } from '@prisma/client';
import { AuthUser } from '../../common/guards/auth.guard';
import { AssessmentsService } from './assessments.service';
declare class QuestionDto {
    prompt: string;
    optionsJson?: Record<string, unknown> | string[];
    correctAnswer?: string;
    points?: number;
}
declare class CreateAssessmentDto {
    title: string;
    type: AssessmentType;
    passingScore?: number;
    rubricJson?: Record<string, unknown>;
    questions: QuestionDto[];
}
declare class SubmitAssessmentDto {
    answers: Record<string, string>;
}
export declare class AssessmentsController {
    private readonly assessmentsService;
    constructor(assessmentsService: AssessmentsService);
    create(req: {
        user: AuthUser;
    }, lessonId: string, dto: CreateAssessmentDto): Promise<{
        questions: {
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    aiGenerate(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        questions: {
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    listForCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<({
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    })[]>;
    listForStudentCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        questions: {
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue;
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
    getForStudent(req: {
        user: AuthUser;
    }, assessmentId: string): Promise<{
        questions: {
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue;
            points: number;
            id: string;
            sortOrder: number;
        }[];
    } & {
        title: string;
        type: import(".prisma/client").$Enums.AssessmentType;
        passingScore: number;
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
    }>;
    listSubmissions(req: {
        user: AuthUser;
    }, assessmentId: string): Promise<({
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
        answersJson: import("@prisma/client/runtime/library").JsonValue;
        submittedAt: Date;
    })[]>;
    submit(req: {
        user: AuthUser;
    }, assessmentId: string, enrollmentId: string, dto: SubmitAssessmentDto): Promise<{
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            enrollmentId: string;
            answersJson: import("@prisma/client/runtime/library").JsonValue;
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
            answersJson: import("@prisma/client/runtime/library").JsonValue;
            submittedAt: Date;
        };
        status: string;
    }>;
}
export {};
