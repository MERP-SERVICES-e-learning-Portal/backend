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
Object.defineProperty(exports, "__esModule", { value: true });
exports.CertificatesService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../common/prisma/prisma.service");
let CertificatesService = class CertificatesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async issueForEnrollment(enrollmentId) {
        const existing = await this.prisma.certificate.findUnique({ where: { enrollmentId } });
        if (existing)
            return existing;
        const enrollment = await this.prisma.enrollment.findUnique({
            where: { id: enrollmentId },
            include: { user: true, course: true },
        });
        if (!enrollment)
            throw new common_1.NotFoundException('Enrollment not found');
        const verificationHash = (0, crypto_1.createHash)('sha256')
            .update(`${enrollment.id}:${enrollment.userId}:${enrollment.courseId}:${Date.now()}`)
            .digest('hex');
        return this.prisma.certificate.create({
            data: {
                enrollmentId,
                verificationHash,
                pdfS3Key: `certificates/${verificationHash}.pdf`,
            },
        });
    }
    async verifyByHash(hash) {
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
    }
};
exports.CertificatesService = CertificatesService;
exports.CertificatesService = CertificatesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], CertificatesService);
//# sourceMappingURL=certificates.service.js.map