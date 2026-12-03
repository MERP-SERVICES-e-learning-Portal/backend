import { PrismaService } from '../../common/prisma/prisma.service';
export declare class CertificatesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    issueForEnrollment(enrollmentId: string): Promise<{
        id: string;
        enrollmentId: string;
        verificationHash: string;
        pdfS3Key: string;
        issuedAt: Date;
    }>;
    verifyByHash(hash: string): Promise<{
        valid: boolean;
        verificationHash: string;
        issuedAt: Date;
        learner: string;
        course: string;
    }>;
}
