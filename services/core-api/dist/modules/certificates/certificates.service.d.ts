import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';
import { CertificatePdfService } from './certificate-pdf.service';
export declare class CertificatesService {
    private readonly prisma;
    private readonly s3;
    private readonly pdfService;
    private readonly redis;
    private readonly mail;
    private readonly logger;
    constructor(prisma: PrismaService, s3: S3StorageService, pdfService: CertificatePdfService, redis: RedisService, mail: MailService);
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
