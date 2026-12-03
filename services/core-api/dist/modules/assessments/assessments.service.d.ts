import { PrismaService } from '../../common/prisma/prisma.service';
export declare class AssessmentsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    submitAssessment(enrollmentId: string, assessmentId: string, answers: Record<string, string>): Promise<{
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
