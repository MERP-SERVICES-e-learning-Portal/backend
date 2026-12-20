import { Injectable, NotFoundException } from '@nestjs/common';
import { EnrollmentStatus, Role, VerificationStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';

export function sanitizeEmailPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function generateTemporaryPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*';
  const all = upper + lower + digits + symbols;
  const buf = randomBytes(14);
  const chars = [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
    symbols[buf[3] % symbols.length],
  ];
  for (let i = 4; i < 14; i++) {
    chars.push(all[buf[i] % all.length]);
  }
  return chars.join('');
}

@Injectable()
export class IdentityProvisioningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  get lmsDomain(): string {
    return process.env.LMS_EMAIL_DOMAIN || 'merpAcademy.com';
  }

  get lmsPortalUrl(): string {
    return process.env.LMS_PORTAL_URL || 'http://localhost:5175';
  }

  async generateUniqueMerpEmail(
    organizationId: string,
    firstName: string,
    lastName: string,
  ): Promise<string> {
    const f = sanitizeEmailPart(firstName) || 'learner';
    const l = sanitizeEmailPart(lastName);
    const base = l ? `${f}.${l}` : f;

    for (let suffix = 0; suffix < 50; suffix++) {
      const local = suffix === 0 ? base : `${base}${suffix + 1}`;
      const candidate = `${local}@${this.lmsDomain}`.toLowerCase();
      const existing = await this.prisma.user.findUnique({
        where: { organizationId_email: { organizationId, email: candidate } },
        select: { id: true },
      });
      if (!existing) return candidate;
    }
    return `${base}.${randomBytes(2).toString('hex')}@${this.lmsDomain}`.toLowerCase();
  }

  /**
   * Provisions a new student with a unique firstname.lastname@merpAcademy.com login ID,
   * keeping their personalEmail for credentials, receipts, nudges, and password resets.
   * Reuses existing account if personalEmail already belongs to this organization.
   */
  async provisionStudentForCourse(input: {
    organizationId: string;
    firstName: string;
    lastName: string;
    personalEmail: string;
    courseId: string;
  }) {
    const course = await this.prisma.course.findFirst({
      where: { id: input.courseId, organizationId: input.organizationId },
      select: { id: true, title: true, priceCents: true, currency: true, status: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const personalEmail = input.personalEmail.trim().toLowerCase();
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const fullName = `${firstName} ${lastName}`.trim();

    let user = await this.prisma.user.findFirst({
      where: {
        organizationId: input.organizationId,
        OR: [{ personalEmail }, { email: personalEmail }],
      },
    });

    let isNewAccount = false;
    let tempPassword: string | null = null;

    if (!user) {
      isNewAccount = true;
      const lmsEmail = await this.generateUniqueMerpEmail(
        input.organizationId,
        firstName,
        lastName,
      );
      tempPassword = generateTemporaryPassword();
      const passwordHash = await bcrypt.hash(tempPassword, 12);

      user = await this.prisma.user.create({
        data: {
          organizationId: input.organizationId,
          email: lmsEmail,
          personalEmail,
          firstName,
          lastName,
          fullName,
          passwordHash,
          role: Role.STUDENT,
          verificationStatus: VerificationStatus.UNVERIFIED,
          mustChangePassword: true,
          onboardedAt: new Date(),
        },
      });
    }

    // Grant free 2-module preview enrollment immediately so learners never get lost in transit.
    const enrollment = await this.prisma.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: {},
      create: {
        userId: user.id,
        courseId: course.id,
        status: EnrollmentStatus.ENROLLED,
      },
    });

    if (tempPassword) {
      await this.mail.sendOnboardingCredentialsEmail({
        organizationId: input.organizationId,
        userId: user.id,
        toEmail: personalEmail,
        fullName: user.fullName,
        lmsEmail: user.email,
        tempPassword,
        courseTitle: course.title,
        lmsUrl: `${this.lmsPortalUrl}/courses/${course.id}`,
      });
    }

    return {
      user: {
        id: user.id,
        lmsEmail: user.email,
        personalEmail: user.personalEmail ?? personalEmail,
        fullName: user.fullName,
        mustChangePassword: user.mustChangePassword,
      },
      enrollmentId: enrollment.id,
      courseId: course.id,
      courseTitle: course.title,
      isNewAccount,
      lmsPortalUrl: this.lmsPortalUrl,
    };
  }

  async resendStudentCredentials(organizationId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
      include: {
        enrollments: {
          include: { course: { select: { title: true, id: true } } },
          orderBy: { enrolledAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!user) throw new NotFoundException('Student not found');

    const toEmail = user.personalEmail || user.email;
    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 12);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: true },
    });

    const latestCourse = user.enrollments[0]?.course;
    await this.mail.sendOnboardingCredentialsEmail({
      organizationId,
      userId: user.id,
      toEmail,
      fullName: user.fullName,
      lmsEmail: user.email,
      tempPassword,
      courseTitle: latestCourse?.title || 'MERP Academy',
      lmsUrl: latestCourse
        ? `${this.lmsPortalUrl}/courses/${latestCourse.id}`
        : this.lmsPortalUrl,
    });

    return { sent: true, toEmail, lmsEmail: user.email };
  }
}
