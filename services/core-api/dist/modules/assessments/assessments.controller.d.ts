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
            id: string;
            sortOrder: number;
            assessmentId: string;
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    aiGenerate(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            assessmentId: string;
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
    listForCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<({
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
    })[]>;
    listForStudentCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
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
            optionsJson: import("@prisma/client/runtime/library").JsonValue;
            points: number;
        }[];
        lessonId: string;
    }[]>;
    getForStudent(req: {
        user: AuthUser;
    }, assessmentId: string): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        answersJson: import("@prisma/client/runtime/library").JsonValue;
    })[]>;
    submit(req: {
        user: AuthUser;
    }, assessmentId: string, enrollmentId: string, dto: SubmitAssessmentDto): Promise<{
        submission: {
            id: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            enrollmentId: string;
            submittedAt: Date;
            assessmentId: string;
            answersJson: import("@prisma/client/runtime/library").JsonValue;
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
            answersJson: import("@prisma/client/runtime/library").JsonValue;
        };
        status: string;
    }>;
}
export {};
