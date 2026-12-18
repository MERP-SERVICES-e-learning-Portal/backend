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
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
    }>;
    aiGenerate(req: {
        user: AuthUser;
    }, lessonId: string): Promise<{
        questions: {
            id: string;
            sortOrder: number;
            prompt: string;
            optionsJson: import("@prisma/client/runtime/library").JsonValue | null;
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
    }>;
    listForCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<({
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
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
    })[]>;
    listForStudentCourse(req: {
        user: AuthUser;
    }, courseId: string): Promise<{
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
        type: import(".prisma/client").$Enums.AssessmentType;
        title: string;
        passingScore: number;
        updatedAt: Date;
        rubricJson: import("@prisma/client/runtime/library").JsonValue | null;
        lessonId: string;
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
        answersJson: import("@prisma/client/runtime/library").JsonValue;
        submittedAt: Date;
    })[]>;
    submit(req: {
        user: AuthUser;
    }, assessmentId: string, enrollmentId: string, dto: SubmitAssessmentDto): Promise<{
        submission: {
            id: string;
            enrollmentId: string;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            assessmentId: string;
            answersJson: import("@prisma/client/runtime/library").JsonValue;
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
            answersJson: import("@prisma/client/runtime/library").JsonValue;
            submittedAt: Date;
        };
        status: string;
    }>;
}
export {};
