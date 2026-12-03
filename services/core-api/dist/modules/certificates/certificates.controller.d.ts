import { CertificatesService } from './certificates.service';
export declare class CertificatesController {
    private readonly certificatesService;
    constructor(certificatesService: CertificatesService);
    verify(hash: string): Promise<{
        valid: boolean;
        verificationHash: string;
        issuedAt: Date;
        learner: string;
        course: string;
    }>;
}
