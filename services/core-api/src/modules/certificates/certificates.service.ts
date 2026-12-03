import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  async issueForEnrollment(enrollmentId: string) {
    const existing = await this.prisma.certificate.findUnique({ where: { enrollmentId } });
    if (existing) return existing;

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: { user: true, course: true },
    });
    if (!enrollment) throw new NotFoundException('Enrollment not found');

    const verificationHash = createHash('sha256')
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

  async verifyByHash(hash: string) {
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
    if (!cert) throw new NotFoundException('Certificate not found or invalid hash');
    return {
      valid: true,
      verificationHash: cert.verificationHash,
      issuedAt: cert.issuedAt,
      learner: cert.enrollment.user.fullName,
      course: cert.enrollment.course.title,
    };
  }
}
