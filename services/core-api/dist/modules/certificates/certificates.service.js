"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var CertificatesService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CertificatesService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const crypto_1 = require("crypto");
const mail_service_1 = require("../../common/mail/mail.service");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const redis_service_1 = require("../../common/redis/redis.service");
const s3_storage_service_1 = require("../../common/storage/s3-storage.service");
const certificate_pdf_service_1 = require("./certificate-pdf.service");
let CertificatesService = CertificatesService_1 = class CertificatesService {
    prisma;
    s3;
    pdfService;
    redis;
    mail;
    logger = new common_1.Logger(CertificatesService_1.name);
    constructor(prisma, s3, pdfService, redis, mail) {
        this.prisma = prisma;
        this.s3 = s3;
        this.pdfService = pdfService;
        this.redis = redis;
        this.mail = mail;
    }
    async issueForEnrollment(enrollmentId) {
        const existing = await this.prisma.certificate.findUnique({ where: { enrollmentId } });
        if (existing)
            return existing;
        const enrollment = await this.prisma.enrollment.findUnique({
            where: { id: enrollmentId },
            include: {
                user: true,
                course: { include: { organization: true } },
            },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        const issuedAt = new Date();
        const verificationHash = (0, crypto_1.createHash)('sha256')
            .update(`${enrollment.id}:${enrollment.userId}:${enrollment.courseId}:${issuedAt.getTime()}`)
            .digest('hex');
        const pdfS3Key = `certificates/${enrollment.course.organizationId}/${verificationHash}.pdf`;
        try {
            const pdfBuffer = await this.pdfService.renderCertificatePdf({
                learnerName: enrollment.user.fullName,
                courseTitle: enrollment.course.title,
                organizationName: enrollment.course.organization.name,
                verificationHash,
                issuedAt,
            });
            await this.s3.uploadBuffer({
                organizationId: enrollment.course.organizationId,
                ownerUserId: enrollment.userId,
                zone: client_1.StorageZone.CERTIFICATES,
                objectKey: pdfS3Key,
                buffer: pdfBuffer,
                mimeType: 'application/pdf',
            });
        }
        catch (err) {
            this.logger.warn(`S3 PDF upload skipped/failed for ${verificationHash}: ${String(err)}`);
        }
        const cert = await this.prisma.certificate.create({
            data: {
                enrollmentId,
                verificationHash,
                pdfS3Key,
                issuedAt,
            },
        });
        await this.mail.sendCertificateEmail(enrollment.user.email, enrollment.user.fullName, enrollment.course.title, verificationHash, enrollment.course.organizationId, enrollment.userId, enrollmentId);
        return cert;
    }
    async verifyByHash(hash) {
        return this.redis.getOrSetJson(`cache:cert:verify:${hash}`, 300, async () => {
            const cert = await this.prisma.certificate.findUnique({
                where: { verificationHash: hash },
                include: {
                    enrollment: {
                        include: {
                            user: { select: { fullName: true, email: true } },
                            course: { select: { title: true, slug: true } },
                        },
                    },
                },
            });
            if (!cert)
                throw new common_1.NotFoundException('Certificate not found or invalid hash');
            return {
                valid: true,
                verificationHash: cert.verificationHash,
                issuedAt: cert.issuedAt,
                learner: cert.enrollment.user.fullName,
                course: cert.enrollment.course.title,
            };
        });
    }
};
exports.CertificatesService = CertificatesService;
exports.CertificatesService = CertificatesService = CertificatesService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        s3_storage_service_1.S3StorageService,
        certificate_pdf_service_1.CertificatePdfService,
        redis_service_1.RedisService,
        mail_service_1.MailService])
], CertificatesService);
//# sourceMappingURL=certificates.service.js.map