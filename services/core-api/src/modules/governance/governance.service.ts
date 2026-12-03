import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  CourseStatus,
  GovernanceActionType,
  OutboxStatus,
  Prisma,
  VerificationStatus,
} from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly s3: S3StorageService,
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
          payload: { approvalId: req.id, actionType: req.actionType, makerId: req.makerId },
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
      const updated = await tx.approvalRequest.update({
        where: { id: request.id },
        data: {
          checkerId: input.checkerId,
          status: input.decision === 'APPROVE' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
          decisionNote: input.decisionNote,
          decidedAt: new Date(),
        },
      });

      if (input.decision === 'APPROVE') {
        await this.executeApprovedAction(tx, request.actionType, request.targetResourceId, input.checkerId);
      }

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
      case GovernanceActionType.SUSPEND_USER:
        await tx.user.update({ where: { id: targetId }, data: { isActive: false } });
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

  async listAuditLogs(organizationId: string) {
    return this.prisma.auditLog.findMany({
      where: { organizationId },
      include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
