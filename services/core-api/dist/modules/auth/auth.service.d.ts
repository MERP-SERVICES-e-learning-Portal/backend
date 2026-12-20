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
    }>;
    login(email: string, password: string, organizationSlug?: string, meta?: {
        ipAddress?: string;
        userAgent?: string;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    refresh(refreshToken: string, meta?: {
        ipAddress?: string;
        userAgent?: string;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    getProfile(userId: string): Promise<{
        id: string;
        createdAt: Date;
        organizationId: string;
        organization: {
            name: string;
            slug: string;
        };
        email: string;
        fullName: string;
        role: import(".prisma/client").$Enums.Role;
        verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
    }>;
    updateProfile(userId: string, fullName: string): Promise<{
        id: string;
        organizationId: string;
        email: string;
        fullName: string;
        role: import(".prisma/client").$Enums.Role;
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
    private issueTokens;
}
