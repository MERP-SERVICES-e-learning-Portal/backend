"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const redis_service_1 = require("../../common/redis/redis.service");
const session_security_1 = require("./session-security");
let AuthService = class AuthService {
    prisma;
    jwtService;
    redis;
    constructor(prisma, jwtService, redis) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.redis = redis;
    }
    async register(input) {
        if (input.role === client_1.Role.SUPER_ADMIN) {
            throw new common_1.ForbiddenException('SUPER_ADMIN accounts cannot be self-registered.');
        }
        const normalizedEmail = input.email.trim().toLowerCase();
        const defaultSlug = process.env.DEFAULT_ORG_SLUG || 'merp-services';
        const slug = input.organizationSlug?.trim() || defaultSlug;
        let org = await this.prisma.organization.findFirst({
            where: { slug, isActive: true },
        });
        if (!org) {
            if (slug !== defaultSlug) {
                throw new common_1.BadRequestException('Organization not found or inactive');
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
            throw new common_1.ConflictException('User already exists in this organization');
        }
        const assignedRole = input.role || client_1.Role.STUDENT;
        const isPortalApplicant = assignedRole === client_1.Role.INSTRUCTOR || assignedRole === client_1.Role.ORG_ADMIN;
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(input.password)) {
            throw new common_1.BadRequestException('Password must be at least 8 characters and include uppercase, lowercase, number, and special character.');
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
                        ? client_1.VerificationStatus.PENDING_REVIEW
                        : client_1.VerificationStatus.UNVERIFIED,
                },
            });
            if (isPortalApplicant) {
                const verification = await tx.userVerification.create({
                    data: {
                        userId: created.id,
                        documentType: 'PORTAL_SIGNUP',
                        documentNumber: assignedRole,
                        s3DocumentKey: `signup/${created.id}`,
                        status: client_1.VerificationStatus.PENDING_REVIEW,
                    },
                });
                const approval = await tx.approvalRequest.create({
                    data: {
                        organizationId: org.id,
                        makerId: created.id,
                        actionType: client_1.GovernanceActionType.APPROVE_USER_KYC,
                        targetResourceId: verification.id,
                        payloadJson: { verificationId: verification.id, requestedRole: assignedRole, email: created.email },
                        reason: `New ${assignedRole} portal registration awaiting Super Admin approval`,
                        status: client_1.ApprovalStatus.PENDING,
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
                        status: client_1.OutboxStatus.PENDING,
                    },
                });
            }
            return created;
        });
        return this.issueTokens(user.id, user.email, user.organizationId, user.role, user.verificationStatus);
    }
    async login(email, password, organizationSlug, meta) {
        const normalizedEmail = email.trim().toLowerCase();
        const lockKey = `auth:lock:${normalizedEmail}`;
        const failKey = `auth:fail:${normalizedEmail}`;
        if (await this.redis.client.get(lockKey)) {
            throw new common_1.HttpException('Account temporarily locked due to repeated failed sign-in attempts. Try again in 15 minutes.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        let user = null;
        if (organizationSlug?.trim()) {
            const org = await this.prisma.organization.findUnique({ where: { slug: organizationSlug.trim() } });
            if (!org)
                throw new common_1.UnauthorizedException('Invalid credentials');
            user = await this.prisma.user.findUnique({
                where: { organizationId_email: { organizationId: org.id, email: normalizedEmail } },
            });
        }
        else {
            user = await this.prisma.user.findFirst({
                where: { email: normalizedEmail, isActive: true },
                orderBy: { createdAt: 'asc' },
            });
        }
        if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
            const fails = await this.redis.client.incr(failKey);
            if (fails === 1)
                await this.redis.client.expire(failKey, 900);
            if (fails >= 5) {
                await this.redis.client.set(lockKey, '1', 'EX', 900);
            }
            throw new common_1.UnauthorizedException('Invalid credentials');
        }
        await this.redis.client.del(failKey);
        return this.issueTokens(user.id, user.email, user.organizationId, user.role, user.verificationStatus, meta);
    }
    async refresh(refreshToken, meta) {
        try {
            const payload = await this.jwtService.verifyAsync(refreshToken, {
                secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
            });
            if (payload.type !== 'refresh') {
                throw new common_1.UnauthorizedException('Invalid refresh token');
            }
            const familyId = payload.familyId;
            let familyCreatedAt = payload.familyCreatedAt;
            if (payload.jti) {
                const tokenHash = (0, crypto_1.createHash)('sha256').update(payload.jti).digest('hex');
                const session = await this.prisma.userSession.findUnique({ where: { tokenHash } });
                if (session?.revokedAt || (await this.redis.isTokenRevoked(payload.jti))) {
                    if (familyId || session?.familyId) {
                        await this.prisma.userSession.updateMany({
                            where: { familyId: familyId || session?.familyId || '', revokedAt: null },
                            data: { revokedAt: new Date() },
                        });
                    }
                    else {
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
                    throw new common_1.UnauthorizedException('Refresh token reuse detected; session family revoked');
                }
                if (session?.familyCreatedAt) {
                    familyCreatedAt = session.familyCreatedAt.getTime();
                }
                const policy = (0, session_security_1.getSessionPolicy)(payload.role);
                if (familyCreatedAt && Date.now() - familyCreatedAt >= policy.absoluteMaxMs) {
                    await this.prisma.userSession
                        .updateMany({ where: { tokenHash }, data: { revokedAt: new Date() } })
                        .catch(() => undefined);
                    throw new common_1.UnauthorizedException('Session absolute lifetime exceeded; please sign in again');
                }
                await this.prisma.userSession
                    .updateMany({ where: { tokenHash }, data: { revokedAt: new Date() } })
                    .catch(() => undefined);
                await this.redis.revokeToken(payload.jti, Math.ceil(policy.refreshMaxAgeMs / 1000));
            }
            const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
            if (!user || !user.isActive) {
                throw new common_1.UnauthorizedException('Account inactive');
            }
            return this.issueTokens(user.id, user.email, user.organizationId, user.role, user.verificationStatus, meta, familyId, familyCreatedAt ? new Date(familyCreatedAt) : undefined);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired refresh token');
        }
    }
    async getProfile(userId) {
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
        if (!user)
            throw new common_1.UnauthorizedException('User not found');
        if (user.verificationStatus === client_1.VerificationStatus.VERIFIED) {
            await this.redis.client.set(`user:verified:${user.id}`, '1', 'EX', 3600).catch(() => undefined);
        }
        return user;
    }
    async updateProfile(userId, fullName) {
        return this.prisma.user.update({
            where: { id: userId },
            data: { fullName },
            select: { id: true, email: true, fullName: true, role: true, organizationId: true },
        });
    }
    async changePassword(userId, currentPassword, newPassword) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
            throw new common_1.UnauthorizedException('Current password is incorrect');
        }
        const passwordHash = await bcrypt.hash(newPassword, 12);
        await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
        await this.revokeAllSessions(userId);
        return { changed: true };
    }
    async logout(jti, refreshToken) {
        await this.redis.revokeToken(jti, 900);
        await this.redis.client.del(`session:active:${jti}`).catch(() => undefined);
        const accessHash = (0, crypto_1.createHash)('sha256').update(jti).digest('hex');
        await this.prisma.userSession
            .updateMany({ where: { tokenHash: accessHash, revokedAt: null }, data: { revokedAt: new Date() } })
            .catch(() => undefined);
        if (refreshToken) {
            try {
                const payload = await this.jwtService.verifyAsync(refreshToken, {
                    secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
                });
                if (payload.jti) {
                    await this.redis.revokeToken(payload.jti, 7 * 24 * 3600);
                }
            }
            catch {
            }
        }
        return { revoked: true };
    }
    async listSessions(userId) {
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
    async revokeSession(userId, sessionId) {
        const res = await this.prisma.userSession.updateMany({
            where: { id: sessionId, userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        return { revoked: res.count > 0 };
    }
    async revokeAllSessions(userId) {
        const res = await this.prisma.userSession.updateMany({
            where: { userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        return { revokedCount: res.count };
    }
    async requestPasswordReset(email, organizationSlug) {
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
        if (!user)
            return generic;
        const rawToken = (0, crypto_1.randomBytes)(32).toString('hex');
        const tokenHash = (0, crypto_1.createHash)('sha256').update(rawToken).digest('hex');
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
                status: client_1.OutboxStatus.PENDING,
            },
        })
            .catch(() => undefined);
        return generic;
    }
    async confirmPasswordReset(token, newPassword) {
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(newPassword)) {
            throw new common_1.BadRequestException('Password must be at least 8 characters and include uppercase, lowercase, number, and special character.');
        }
        const tokenHash = (0, crypto_1.createHash)('sha256').update(token.trim()).digest('hex');
        const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
        if (!record || record.usedAt || record.expiresAt < new Date()) {
            throw new common_1.BadRequestException('Invalid or expired password reset token');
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
    async setupMfa(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { email: true },
        });
        if (!user)
            throw new common_1.UnauthorizedException('User not found');
        const secret = (0, session_security_1.generateTotpSecret)();
        await this.prisma.user.update({
            where: { id: userId },
            data: { mfaSecret: secret, mfaEnabled: false },
        });
        return { secret, otpauthUri: (0, session_security_1.buildOtpAuthUri)(user.email, secret) };
    }
    async enableMfa(userId, code) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { mfaSecret: true },
        });
        if (!user?.mfaSecret || !(0, session_security_1.verifyTotpCode)(user.mfaSecret, code)) {
            throw new common_1.UnauthorizedException('Invalid TOTP verification code');
        }
        await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
        return { mfaEnabled: true };
    }
    async verifyMfaStepUp(userId, jti, code) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { mfaEnabled: true, mfaSecret: true },
        });
        if (!user?.mfaEnabled || !user.mfaSecret || !(0, session_security_1.verifyTotpCode)(user.mfaSecret, code)) {
            throw new common_1.UnauthorizedException('Invalid MFA code');
        }
        await this.redis.client.set(`mfa:stepup:${jti}`, '1', 'EX', 600).catch(() => undefined);
        return { verified: true, expiresInSeconds: 600 };
    }
    async disableMfa(userId, code) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { mfaEnabled: true, mfaSecret: true },
        });
        if (!user?.mfaEnabled || !user.mfaSecret || !(0, session_security_1.verifyTotpCode)(user.mfaSecret, code)) {
            throw new common_1.UnauthorizedException('Invalid MFA code');
        }
        await this.prisma.user.update({
            where: { id: userId },
            data: { mfaEnabled: false, mfaSecret: null },
        });
        return { mfaEnabled: false };
    }
    async issueTokens(sub, email, organizationId, role, verificationStatus, meta, existingFamilyId, existingFamilyCreatedAt) {
        const policy = (0, session_security_1.getSessionPolicy)(role);
        const jti = (0, crypto_1.randomUUID)();
        const familyId = existingFamilyId || (0, crypto_1.randomUUID)();
        const familyCreatedAt = existingFamilyCreatedAt || new Date();
        const remainingMs = Math.max(60_000, policy.absoluteMaxMs - (Date.now() - familyCreatedAt.getTime()));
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
        const refreshToken = await this.jwtService.signAsync({ ...payload, type: 'refresh' }, {
            secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
            expiresIn: `${Math.floor(remainingMs / 1000)}s`,
        });
        const tokenHash = (0, crypto_1.createHash)('sha256').update(jti).digest('hex');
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
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        redis_service_1.RedisService])
], AuthService);
//# sourceMappingURL=auth.service.js.map