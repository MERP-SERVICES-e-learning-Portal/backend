import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  CourseStatus,
  EmailStatus,
  EngagementRisk,
  EnrollmentStatus,
  GovernanceActionType,
  OutboxStatus,
  Prisma,
  Role,
  VerificationStatus,
} from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly s3: S3StorageService,
    private readonly redis: RedisService,
  ) {}

  /** Maker (Admin) submits an action for Super Admin vetting before it reaches students. */
  async createApprovalRequest(input: {
    organizationId: string;
    makerId: string;
    actionType: GovernanceActionType;
    targetResourceId: string;
    payloadJson: Prisma.InputJsonValue;
    reason?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const req = await tx.approvalRequest.create({
        data: {
          organizationId: input.organizationId,
          makerId: input.makerId,
          actionType: input.actionType,
          targetResourceId: input.targetResourceId,
          payloadJson: input.payloadJson,
          reason: input.reason,
          status: ApprovalStatus.PENDING,
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'ApprovalRequest',
          aggregateId: req.id,
          eventType: 'governance.approval_requested',
          payload: {
            approvalId: req.id,
            organizationId: input.organizationId,
            actionType: req.actionType,
            makerId: req.makerId,
          },
          status: OutboxStatus.PENDING,
        },
      });

      await this.audit.log({
        organizationId: input.organizationId,
        actorUserId: input.makerId,
        action: `APPROVAL_REQUESTED:${input.actionType}`,
        resourceType: 'ApprovalRequest',
        resourceId: req.id,
        metadata: { targetResourceId: input.targetResourceId, reason: input.reason },
      });

      return req;
    });
  }

  /** Checker (Super Admin) vets and approves/rejects; enforces strict Four-Eyes (maker !== checker). */
  async decideApprovalRequest(input: {
    organizationId: string;
    checkerId: string;
    approvalId: string;
    decision: 'APPROVE' | 'REJECT';
    decisionNote?: string;
  }) {
    const request = await this.prisma.approvalRequest.findFirst({
      where: { id: input.approvalId, organizationId: input.organizationId },
    });
    if (!request) throw new NotFoundException('Approval request not found');
    if (request.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException(`Approval request already ${request.status}`);
    }
    if (request.makerId === input.checkerId) {
      throw new ForbiddenException('Segregation of duties: Maker cannot approve their own request.');
    }

    return this.prisma.$transaction(async (tx) => {
      const claim = await tx.approvalRequest.updateMany({
        where: {
          id: request.id,
          status: ApprovalStatus.PENDING,
          version: request.version,
        },
        data: {
          checkerId: input.checkerId,
          status: input.decision === 'APPROVE' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
          decisionNote: input.decisionNote,
          decidedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (claim.count === 0) {
        throw new ConflictException('Approval request was modified concurrently; please refresh.');
      }

      const updated = await tx.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });

      if (input.decision === 'APPROVE') {
        await this.executeApprovedAction(tx, request.actionType, request.targetResourceId, input.checkerId);
      }

      await this.redis.invalidatePrefix(`cache:dashboard:${input.organizationId}`);
      await this.redis.invalidatePrefix(`cache:courses:pub:${input.organizationId}`);

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'ApprovalRequest',
          aggregateId: request.id,
          eventType: 'governance.approval_decided',
          payload: {
            approvalId: request.id,
            organizationId: input.organizationId,
            decision: input.decision,
            actionType: request.actionType,
          },
          status: OutboxStatus.PENDING,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: input.organizationId,
          actorUserId: input.checkerId,
          action: `APPROVAL_${input.decision}:${request.actionType}`,
          resourceType: 'ApprovalRequest',
          resourceId: request.id,
          metadata: { targetResourceId: request.targetResourceId, decisionNote: input.decisionNote },
        },
      });

      return updated;
    });
  }

  private async executeApprovedAction(
    tx: Prisma.TransactionClient,
    actionType: GovernanceActionType,
    targetId: string,
    checkerId: string,
  ) {
    switch (actionType) {
      case GovernanceActionType.PUBLISH_COURSE:
        await tx.course.update({ where: { id: targetId }, data: { status: CourseStatus.PUBLISHED } });
        break;
      case GovernanceActionType.ARCHIVE_COURSE:
        await tx.course.update({ where: { id: targetId }, data: { status: CourseStatus.ARCHIVED } });
        break;
      case GovernanceActionType.DELETE_COURSE: {
        const [enrollmentCount, orderCount] = await Promise.all([
          tx.enrollment.count({ where: { courseId: targetId } }),
          tx.order.count({ where: { courseId: targetId } }),
        ]);
        if (enrollmentCount > 0 || orderCount > 0) {
          // Preserve student progress, certificates, and financial history by archiving instead of hard-deleting.
          await tx.course.update({
            where: { id: targetId },
            data: { status: CourseStatus.ARCHIVED },
          });
        } else {
          await tx.course.delete({ where: { id: targetId } });
        }
        break;
      }
      case GovernanceActionType.SUSPEND_USER:
        await tx.user.update({ where: { id: targetId }, data: { isActive: false } });
        await this.redis.markUserSuspended(targetId, 900);
        break;
      case GovernanceActionType.CREATE_AUTOMATION_RULE:
        await tx.automationRule.update({ where: { id: targetId }, data: { isActive: true } });
        break;
      case GovernanceActionType.APPROVE_USER_KYC: {
        const verification = await tx.userVerification.update({
          where: { id: targetId },
          data: {
            status: VerificationStatus.VERIFIED,
            reviewedByUserId: checkerId,
            reviewedAt: new Date(),
          },
        });
        await tx.user.update({
          where: { id: verification.userId },
          data: { verificationStatus: VerificationStatus.VERIFIED },
        });
        await this.redis.client
          .set(`user:verified:${verification.userId}`, '1', 'EX', 3600)
          .catch(() => undefined);
        break;
      }
    }
  }

  async listPendingApprovals(organizationId: string) {
    return this.prisma.approvalRequest.findMany({
      where: { organizationId, status: ApprovalStatus.PENDING },
      include: {
        maker: { select: { id: true, fullName: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async listPendingVerifications(organizationId: string) {
    const items = await this.prisma.userVerification.findMany({
      where: { status: VerificationStatus.PENDING_REVIEW, user: { organizationId } },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
      },
      orderBy: { submittedAt: 'asc' },
    });

    return Promise.all(
      items.map(async (item) => ({
        ...item,
        presignedDocumentUrl: await this.s3.createPresignedDownload(item.s3DocumentKey, 120),
      })),
    );
  }

  async listAuditLogs(organizationId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { organizationId },
        include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where: { organizationId } }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async getAdminDashboard(organizationId: string) {
    return this.redis.getOrSetJson(`cache:dashboard:${organizationId}`, 15, async () => {
      const [
        totalStudents,
        verifiedStudents,
        pendingKycCount,
        pendingApprovalsCount,
        draftCourses,
        publishedCourses,
        archivedCourses,
        totalEnrollments,
        completedEnrollments,
      ] = await Promise.all([
        this.prisma.user.count({ where: { organizationId, role: Role.STUDENT } }),
        this.prisma.user.count({
          where: { organizationId, role: Role.STUDENT, verificationStatus: VerificationStatus.VERIFIED },
        }),
        this.prisma.userVerification.count({
          where: { status: VerificationStatus.PENDING_REVIEW, user: { organizationId } },
        }),
        this.prisma.approvalRequest.count({
          where: { organizationId, status: ApprovalStatus.PENDING },
        }),
        this.prisma.course.count({ where: { organizationId, status: CourseStatus.DRAFT } }),
        this.prisma.course.count({ where: { organizationId, status: CourseStatus.PUBLISHED } }),
        this.prisma.course.count({ where: { organizationId, status: CourseStatus.ARCHIVED } }),
        this.prisma.enrollment.count({ where: { course: { organizationId } } }),
        this.prisma.enrollment.count({
          where: { course: { organizationId }, status: EnrollmentStatus.COMPLETED },
        }),
      ]);

      return {
        totalStudents,
        verifiedStudents,
        pendingKycCount,
        pendingApprovalsCount,
        coursesByStatus: {
          draft: draftCourses,
          published: publishedCourses,
          archived: archivedCourses,
        },
        totalEnrollments,
        completedEnrollments,
        completionRatePct:
          totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0,
      };
    });
  }

  async listOrgCourses(organizationId: string, page = 1, limit = 20, q?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.CourseWhereInput = {
      organizationId,
      ...(q?.trim()
        ? {
            OR: [
              { title: { contains: q.trim(), mode: 'insensitive' } },
              { description: { contains: q.trim(), mode: 'insensitive' } },
              { category: { contains: q.trim(), mode: 'insensitive' } },
              { slug: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: {
          instructor: { select: { id: true, fullName: true } },
          modules: {
            orderBy: { sortOrder: 'asc' },
            include: { lessons: { orderBy: { sortOrder: 'asc' } } },
          },
          _count: { select: { enrollments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.course.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async suggestOrgCourses(organizationId: string, q?: string) {
    const term = (q || '').trim();
    const cacheKey = `cache:courses:suggest:${organizationId}:${term.toLowerCase()}`;
    return this.redis.getOrSetJson(cacheKey, 15, async () => {
      const courseWhere: Prisma.CourseWhereInput = {
        organizationId,
        ...(term
          ? {
              OR: [
                { title: { contains: term, mode: 'insensitive' } },
                { category: { contains: term, mode: 'insensitive' } },
                { slug: { contains: term, mode: 'insensitive' } },
                { description: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      };

      const [courses, categoryRows, lessons] = await Promise.all([
        this.prisma.course.findMany({
          where: courseWhere,
          select: {
            id: true,
            title: true,
            slug: true,
            category: true,
            status: true,
            priceCents: true,
            currency: true,
          },
          orderBy: { updatedAt: 'desc' },
          take: 6,
        }),
        this.prisma.course.findMany({
          where: {
            organizationId,
            ...(term ? { category: { contains: term, mode: 'insensitive' } } : {}),
          },
          select: { category: true },
          distinct: ['category'],
          take: 6,
        }),
        term
          ? this.prisma.lesson.findMany({
              where: {
                title: { contains: term, mode: 'insensitive' },
                module: { course: { organizationId } },
              },
              select: {
                id: true,
                title: true,
                module: { select: { course: { select: { id: true, title: true } } } },
              },
              take: 4,
            })
          : Promise.resolve([]),
      ]);

      return {
        courses,
        categories: categoryRows.map((r) => r.category).filter(Boolean),
        lessons: lessons.map((l) => ({
          id: l.id,
          title: l.title,
          courseId: l.module.course.id,
          courseTitle: l.module.course.title,
        })),
      };
    });
  }

  async listStudents(organizationId: string, page = 1, limit = 20, q?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {
      organizationId,
      role: Role.STUDENT,
      ...(q?.trim()
        ? {
            OR: [
              { fullName: { contains: q.trim(), mode: 'insensitive' } },
              { email: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          verificationStatus: true,
          emailVerifiedAt: true,
          isActive: true,
          createdAt: true,
          _count: { select: { enrollments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async getStudentDetail(organizationId: string, userId: string) {
    const student = await this.prisma.user.findFirst({
      where: { id: userId, organizationId, role: Role.STUDENT },
      select: {
        id: true,
        email: true,
        fullName: true,
        verificationStatus: true,
        emailVerifiedAt: true,
        isActive: true,
        createdAt: true,
        enrollments: {
          include: {
            course: { select: { id: true, title: true, slug: true } },
            certificate: { select: { verificationHash: true, issuedAt: true } },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  async listCertificates(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where: Prisma.CertificateWhereInput = { enrollment: { course: { organizationId } } };
    const [items, total] = await Promise.all([
      this.prisma.certificate.findMany({
        where,
        include: {
          enrollment: {
            include: {
              user: { select: { id: true, fullName: true, email: true } },
              course: { select: { id: true, title: true, slug: true } },
            },
          },
        },
        orderBy: { issuedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.certificate.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async getEngagementSummary(organizationId: string) {
    return this.redis.getOrSetJson(`cache:engagement:summary:${organizationId}`, 15, async () => {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const activeWhere: Prisma.EnrollmentWhereInput = {
        course: { organizationId },
        status: { in: [EnrollmentStatus.ENROLLED, EnrollmentStatus.IN_PROGRESS] },
      };

      const [healthyCount, warningCount, atRiskCount, criticalCount, emailsSent24h, emailsFailed24h] =
        await Promise.all([
          this.prisma.enrollment.count({
            where: { ...activeWhere, engagementRisk: EngagementRisk.HEALTHY },
          }),
          this.prisma.enrollment.count({
            where: { ...activeWhere, engagementRisk: EngagementRisk.WARNING },
          }),
          this.prisma.enrollment.count({
            where: { ...activeWhere, engagementRisk: EngagementRisk.AT_RISK },
          }),
          this.prisma.enrollment.count({
            where: { ...activeWhere, engagementRisk: EngagementRisk.CRITICAL },
          }),
          this.prisma.emailDeliveryLog.count({
            where: { organizationId, status: EmailStatus.SENT, createdAt: { gte: since24h } },
          }),
          this.prisma.emailDeliveryLog.count({
            where: { organizationId, status: EmailStatus.FAILED, createdAt: { gte: since24h } },
          }),
        ]);

      return {
        healthyCount,
        warningCount,
        atRiskCount,
        criticalCount,
        emailsSent24h,
        emailsFailed24h,
      };
    });
  }

  async listMailLogs(
    organizationId: string,
    page = 1,
    limit = 20,
    q?: string,
    status?: EmailStatus,
  ) {
    const skip = (page - 1) * limit;
    const where: Prisma.EmailDeliveryLogWhereInput = {
      organizationId,
      ...(status ? { status } : {}),
      ...(q?.trim()
        ? {
            OR: [
              { toEmail: { contains: q.trim(), mode: 'insensitive' } },
              { subject: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.emailDeliveryLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.emailDeliveryLog.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async listAtRiskEnrollments(
    organizationId: string,
    page = 1,
    limit = 20,
    q?: string,
    risk?: EngagementRisk,
  ) {
    const skip = (page - 1) * limit;
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const where: Prisma.EnrollmentWhereInput = {
      course: { organizationId },
      status: { in: [EnrollmentStatus.ENROLLED, EnrollmentStatus.IN_PROGRESS] },
      ...(risk
        ? { engagementRisk: risk }
        : {
            OR: [
              { engagementRisk: { not: EngagementRisk.HEALTHY } },
              { lastActivityAt: { lt: threeDaysAgo } },
            ],
          }),
      ...(q?.trim()
        ? {
            AND: [
              {
                OR: [
                  { user: { fullName: { contains: q.trim(), mode: 'insensitive' } } },
                  { user: { email: { contains: q.trim(), mode: 'insensitive' } } },
                  { course: { title: { contains: q.trim(), mode: 'insensitive' } } },
                ],
              },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          course: { select: { id: true, title: true } },
        },
        orderBy: { lastActivityAt: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.enrollment.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async listPortalUsers(organizationId: string, page = 1, limit = 20, q?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {
      organizationId,
      ...(q?.trim()
        ? {
            OR: [
              { fullName: { contains: q.trim(), mode: 'insensitive' } },
              { email: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          verificationStatus: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async updateUserRole(
    organizationId: string,
    actorId: string,
    targetUserId: string,
    role: Role,
  ) {
    if (actorId === targetUserId) {
      throw new ForbiddenException('Super Admin cannot change their own role');
    }
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, organizationId },
    });
    if (!target) throw new NotFoundException('User not found in organization');

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role },
      select: { id: true, email: true, fullName: true, role: true, verificationStatus: true },
    });
    await this.audit.log({
      organizationId,
      actorUserId: actorId,
      action: 'USER_ROLE_UPDATED',
      resourceType: 'User',
      resourceId: targetUserId,
      metadata: { previousRole: target.role, newRole: role },
    });
    return updated;
  }
}
