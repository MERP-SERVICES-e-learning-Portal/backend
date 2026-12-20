import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ApprovalStatus,
  GovernanceActionType,
  OutboxStatus,
  Role,
  VerificationStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import {
  buildOtpAuthUri,
  generateTotpSecret,
  getSessionPolicy,
  verifyTotpCode,
} from './session-security';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) {}

  async register(input: {
    organizationSlug?: string;
    organizationName?: string;
    email: string;
    password: string;
    fullName: string;
    role?: Role;
  }) {
    if (input.role === Role.SUPER_ADMIN) {
      throw new ForbiddenException('SUPER_ADMIN accounts cannot be self-registered.');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const defaultSlug = process.env.DEFAULT_ORG_SLUG || 'merp-services';
    const slug = input.organizationSlug?.trim() || defaultSlug;
    let org = await this.prisma.organization.findFirst({
      where: { slug, isActive: true },
    });
    if (!org) {
      if (slug !== defaultSlug) {
        throw new BadRequestException('Organization not found or inactive');
      }
      org = await this.prisma.organization.create({
        data: {
          slug,
          name: input.organizationName || slug,
        },
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: org.id, email: normalizedEmail } },
    });
    if (existing) {
      throw new ConflictException('User already exists in this organization');
    }

    const assignedRole = input.role || Role.STUDENT;
    const isPortalApplicant = assignedRole === Role.INSTRUCTOR || assignedRole === Role.ORG_ADMIN;
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(input.password)) {
      throw new BadRequestException(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
      );
    }
    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          organizationId: org.id,
          email: normalizedEmail,
          passwordHash,
          fullName: input.fullName,
          role: assignedRole,
          verificationStatus: isPortalApplicant
            ? VerificationStatus.PENDING_REVIEW
            : VerificationStatus.UNVERIFIED,
        },
      });

      if (isPortalApplicant) {
        const verification = await tx.userVerification.create({
          data: {
            userId: created.id,
            documentType: 'PORTAL_SIGNUP',
            documentNumber: assignedRole,
            s3DocumentKey: `signup/${created.id}`,
            status: VerificationStatus.PENDING_REVIEW,
          },
        });

        const approval = await tx.approvalRequest.create({
          data: {
            organizationId: org.id,
            makerId: created.id,
            actionType: GovernanceActionType.APPROVE_USER_KYC,
            targetResourceId: verification.id,
            payloadJson: { verificationId: verification.id, requestedRole: assignedRole, email: created.email },
            reason: `New ${assignedRole} portal registration awaiting Super Admin approval`,
            status: ApprovalStatus.PENDING,
          },
        });

        await tx.outboxEvent.create({
          data: {
            aggregateType: 'ApprovalRequest',
            aggregateId: approval.id,
            eventType: 'governance.approval_requested',
            payload: {
              approvalId: approval.id,
              organizationId: org.id,
              actionType: approval.actionType,
              makerId: created.id,
            },
            status: OutboxStatus.PENDING,
          },
        });
      }

      return created;
    });

    return this.issueTokens(
      user.id,
      user.email,
      user.organizationId,
      user.role,
      user.verificationStatus,
    );
  }

  async login(
    email: string,
    password: string,
    organizationSlug?: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ) {
    const normalizedEmail = email.trim().toLowerCase();
    const lockKey = `auth:lock:${normalizedEmail}`;
    const failKey = `auth:fail:${normalizedEmail}`;

    if (await this.redis.client.get(lockKey)) {
      throw new HttpException(
        'Account temporarily locked due to repeated failed sign-in attempts. Try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let user = null;
    if (organizationSlug?.trim()) {
      const org = await this.prisma.organization.findUnique({ where: { slug: organizationSlug.trim() } });
      if (!org) throw new UnauthorizedException('Invalid credentials');
      user = await this.prisma.user.findUnique({
        where: { organizationId_email: { organizationId: org.id, email: normalizedEmail } },
      });
    } else {
      user = await this.prisma.user.findFirst({
        where: { email: normalizedEmail, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
    }

    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
      const fails = await this.redis.client.incr(failKey);
      if (fails === 1) await this.redis.client.expire(failKey, 900);
      if (fails >= 5) {
        await this.redis.client.set(lockKey, '1', 'EX', 900);
      }
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.redis.client.del(failKey);
    return this.issueTokens(
      user.id,
      user.email,
      user.organizationId,
      user.role,
      user.verificationStatus,
      meta,
    );
  }

  async refresh(refreshToken: string, meta?: { ipAddress?: string; userAgent?: string }) {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        organizationId: string;
        role: Role;
        jti: string;
        familyId?: string;
        familyCreatedAt?: number;
        type?: string;
      }>(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
      });

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const familyId = payload.familyId;
      let familyCreatedAt = payload.familyCreatedAt;

      if (payload.jti) {
        const tokenHash = createHash('sha256').update(payload.jti).digest('hex');
        const session = await this.prisma.userSession.findUnique({ where: { tokenHash } });

        // Token reuse detection: presenting an already-revoked token indicates potential theft.
        if (session?.revokedAt || (await this.redis.isTokenRevoked(payload.jti))) {
          if (familyId || session?.familyId) {
            await this.prisma.userSession.updateMany({
              where: { familyId: familyId || session?.familyId || '', revokedAt: null },
              data: { revokedAt: new Date() },
            });
          } else {
            await this.revokeAllSessions(payload.sub);
          }
          await this.prisma.auditLog
            .create({
              data: {
                organizationId: payload.organizationId,
                actorUserId: payload.sub,
                action: 'AUTH_REFRESH_REUSE_DETECTED',
                resourceType: 'UserSession',
                resourceId: session?.id || payload.jti,
                metadata: { familyId: familyId || session?.familyId, ipAddress: meta?.ipAddress },
              },
            })
            .catch(() => undefined);
          throw new UnauthorizedException('Refresh token reuse detected; session family revoked');
        }

        if (session?.familyCreatedAt) {
          familyCreatedAt = session.familyCreatedAt.getTime();
        }

        const policy = getSessionPolicy(payload.role);
        if (familyCreatedAt && Date.now() - familyCreatedAt >= policy.absoluteMaxMs) {
          await this.prisma.userSession
            .updateMany({ where: { tokenHash }, data: { revokedAt: new Date() } })
            .catch(() => undefined);
          throw new UnauthorizedException('Session absolute lifetime exceeded; please sign in again');
        }

        await this.prisma.userSession
          .updateMany({ where: { tokenHash }, data: { revokedAt: new Date() } })
          .catch(() => undefined);
        await this.redis.revokeToken(payload.jti, Math.ceil(policy.refreshMaxAgeMs / 1000));
      }

      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.isActive) {
        throw new UnauthorizedException('Account inactive');
      }

      return this.issueTokens(
        user.id,
        user.email,
        user.organizationId,
        user.role,
        user.verificationStatus,
        meta,
        familyId,
        familyCreatedAt ? new Date(familyCreatedAt) : undefined,
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        verificationStatus: true,
        organizationId: true,
        createdAt: true,
        organization: { select: { name: true, slug: true } },
      },
    });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.verificationStatus === VerificationStatus.VERIFIED) {
      await this.redis.client.set(`user:verified:${user.id}`, '1', 'EX', 3600).catch(() => undefined);
    }
    return user;
  }

  async updateProfile(userId: string, fullName: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { fullName },
      select: { id: true, email: true, fullName: true, role: true, organizationId: true },
    });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.revokeAllSessions(userId);
    return { changed: true };
  }

  async logout(jti: string, refreshToken?: string): Promise<{ revoked: boolean }> {
    await this.redis.revokeToken(jti, 900);
    await this.redis.client.del(`session:active:${jti}`).catch(() => undefined);
    const accessHash = createHash('sha256').update(jti).digest('hex');
    await this.prisma.userSession
      .updateMany({ where: { tokenHash: accessHash, revokedAt: null }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
    if (refreshToken) {
      try {
        const payload = await this.jwtService.verifyAsync<{ jti?: string }>(refreshToken, {
          secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
        });
        if (payload.jti) {
          await this.redis.revokeToken(payload.jti, 7 * 24 * 3600);
        }
      } catch {
        // ignore expired/invalid refresh token on logout
      }
    }
    return { revoked: true };
  }

  async listSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        lastActiveAt: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { lastActiveAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const res = await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revoked: res.count > 0 };
  }

  async revokeAllSessions(userId: string) {
    const res = await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revokedCount: res.count };
  }

  async requestPasswordReset(email: string, organizationSlug?: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const generic = {
      message: 'If an account matches that email, password reset instructions have been sent.',
    };

    const user = organizationSlug?.trim()
      ? await this.prisma.user.findFirst({
          where: {
            email: normalizedEmail,
            isActive: true,
            organization: { slug: organizationSlug.trim() },
          },
          select: { id: true, email: true, organizationId: true },
        })
      : await this.prisma.user.findFirst({
          where: { email: normalizedEmail, isActive: true },
          select: { id: true, email: true, organizationId: true },
        });

    if (!user) return generic;

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    await this.prisma.outboxEvent
      .create({
        data: {
          aggregateType: 'User',
          aggregateId: user.id,
          eventType: 'auth.password_reset_requested',
          payload: {
            userId: user.id,
            organizationId: user.organizationId,
            email: user.email,
            resetTokenHash: tokenHash,
            resetPath: `/reset-password?token=${rawToken}`,
          },
          status: OutboxStatus.PENDING,
        },
      })
      .catch(() => undefined);

    return generic;
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(newPassword)) {
      throw new BadRequestException(
        'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
      );
    }

    const tokenHash = createHash('sha256').update(token.trim()).digest('hex');
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
    ]);
    await this.revokeAllSessions(record.userId);
    return { reset: true };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) throw new UnauthorizedException('User not found');
    const secret = generateTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: secret, mfaEnabled: false },
    });
    return { secret, otpauthUri: buildOtpAuthUri(user.email, secret) };
  }

  async enableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaSecret: true },
    });
    if (!user?.mfaSecret || !verifyTotpCode(user.mfaSecret, code)) {
      throw new UnauthorizedException('Invalid TOTP verification code');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
    return { mfaEnabled: true };
  }

  async verifyMfaStepUp(userId: string, jti: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaEnabled: true, mfaSecret: true },
    });
    if (!user?.mfaEnabled || !user.mfaSecret || !verifyTotpCode(user.mfaSecret, code)) {
      throw new UnauthorizedException('Invalid MFA code');
    }
    await this.redis.client.set(`mfa:stepup:${jti}`, '1', 'EX', 600).catch(() => undefined);
    return { verified: true, expiresInSeconds: 600 };
  }

  async disableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mfaEnabled: true, mfaSecret: true },
    });
    if (!user?.mfaEnabled || !user.mfaSecret || !verifyTotpCode(user.mfaSecret, code)) {
      throw new UnauthorizedException('Invalid MFA code');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecret: null },
    });
    return { mfaEnabled: false };
  }

  private async issueTokens(
    sub: string,
    email: string,
    organizationId: string,
    role: Role,
    verificationStatus: VerificationStatus,
    meta?: { ipAddress?: string; userAgent?: string },
    existingFamilyId?: string,
    existingFamilyCreatedAt?: Date,
  ) {
    const policy = getSessionPolicy(role);
    const jti = randomUUID();
    const familyId = existingFamilyId || randomUUID();
    const familyCreatedAt = existingFamilyCreatedAt || new Date();
    const remainingMs = Math.max(
      60_000,
      policy.absoluteMaxMs - (Date.now() - familyCreatedAt.getTime()),
    );
    const payload = {
      sub,
      email,
      organizationId,
      role,
      verificationStatus,
      idleCheck: true,
      jti,
      familyId,
      familyCreatedAt: familyCreatedAt.getTime(),
    };

    await this.redis.client
      .set(`session:active:${jti}`, '1', 'EX', policy.idleTtlSeconds)
      .catch(() => undefined);

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
      expiresIn: policy.accessTtl,
    });
    const refreshToken = await this.jwtService.signAsync(
      { ...payload, type: 'refresh' },
      {
        secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
        expiresIn: `${Math.floor(remainingMs / 1000)}s`,
      },
    );

    const tokenHash = createHash('sha256').update(jti).digest('hex');
    await this.prisma.userSession
      .create({
        data: {
          userId: sub,
          tokenHash,
          familyId,
          familyCreatedAt,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent?.slice(0, 255),
          expiresAt: new Date(Date.now() + remainingMs),
        },
      })
      .catch(() => undefined);

    const user = await this.prisma.user.findUnique({
      where: { id: sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        verificationStatus: true,
        organizationId: true,
        mfaEnabled: true,
      },
    });

    return { accessToken, refreshToken, user, maxAgeMs: remainingMs };
  }
}
