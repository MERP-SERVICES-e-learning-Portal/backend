import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
export declare class AuthService {
    private readonly prisma;
    private readonly jwtService;
    private readonly redis;
    constructor(prisma: PrismaService, jwtService: JwtService, redis: RedisService);
    register(input: {
        organizationSlug?: string;
        organizationName?: string;
        email: string;
        password: string;
        fullName: string;
        role?: Role;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
        } | null;
    }>;
    login(email: string, password: string, organizationSlug?: string, meta?: {
        ipAddress?: string;
        userAgent?: string;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
        } | null;
    }>;
    refresh(refreshToken: string, meta?: {
        ipAddress?: string;
        userAgent?: string;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
        } | null;
    }>;
    getProfile(userId: string): Promise<{
        id: string;
        createdAt: Date;
        organization: {
            name: string;
            slug: string;
        };
        organizationId: string;
        role: import(".prisma/client").$Enums.Role;
        email: string;
        fullName: string;
        verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
    }>;
    updateProfile(userId: string, fullName: string): Promise<{
        id: string;
        organizationId: string;
        role: import(".prisma/client").$Enums.Role;
        email: string;
        fullName: string;
    }>;
    changePassword(userId: string, currentPassword: string, newPassword: string): Promise<{
        changed: boolean;
    }>;
    logout(jti: string, refreshToken?: string): Promise<{
        revoked: boolean;
    }>;
    listSessions(userId: string): Promise<{
        id: string;
        createdAt: Date;
        ipAddress: string | null;
        userAgent: string | null;
        lastActiveAt: Date;
        expiresAt: Date;
    }[]>;
    revokeSession(userId: string, sessionId: string): Promise<{
        revoked: boolean;
    }>;
    revokeAllSessions(userId: string): Promise<{
        revokedCount: number;
    }>;
    requestPasswordReset(email: string, organizationSlug?: string): Promise<{
        message: string;
    }>;
    confirmPasswordReset(token: string, newPassword: string): Promise<{
        reset: boolean;
    }>;
    private issueTokens;
}
