import { AssessmentsService } from './assessments.service';
declare class SubmitAssessmentDto {
    answers: Record<string, string>;
}
export declare class AssessmentsController {
    private readonly assessmentsService;
    constructor(assessmentsService: AssessmentsService);
    submit(assessmentId: string, enrollmentId: string, dto: SubmitAssessmentDto): Promise<{
        submission: {
            id: string;
            assessmentId: string;
            answersJson: import("@prisma/client/runtime/library").JsonValue;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            submittedAt: Date;
            enrollmentId: string;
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
            assessmentId: string;
            answersJson: import("@prisma/client/runtime/library").JsonValue;
            status: import(".prisma/client").$Enums.SubmissionStatus;
            submittedAt: Date;
            enrollmentId: string;
        };
        status: string;
    }>;
}
export {};
