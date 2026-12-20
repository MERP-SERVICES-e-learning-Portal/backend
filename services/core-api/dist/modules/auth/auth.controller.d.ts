import type { Response } from 'express';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/guards/auth.guard';
import { AuthService } from './auth.service';
declare class RegisterDto {
    organizationSlug?: string;
    organizationName?: string;
    email: string;
    password: string;
    fullName: string;
    role?: Role;
}
declare class LoginDto {
    organizationSlug?: string;
    email: string;
    password: string;
}
declare class RefreshDto {
    refreshToken?: string;
}
declare class ForgotPasswordDto {
    email: string;
    organizationSlug?: string;
}
declare class ResetPasswordDto {
    token: string;
    newPassword: string;
}
declare class MfaCodeDto {
    code: string;
}
declare class UpdateProfileDto {
    fullName: string;
}
declare class ChangePasswordDto {
    currentPassword: string;
    newPassword: string;
}
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    register(dto: RegisterDto, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
            mfaEnabled: boolean;
        } | null;
        maxAgeMs: number;
    }>;
    login(dto: LoginDto, req: {
        ip?: string;
        headers?: Record<string, string | string[] | undefined>;
    }, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
            mfaEnabled: boolean;
        } | null;
        maxAgeMs: number;
    }>;
    refresh(dto: RefreshDto, req: {
        ip?: string;
        headers?: Record<string, string | string[] | undefined>;
    }, res: Response): Promise<{
        accessToken: string;
        refreshToken: string;
        user: {
            id: string;
            organizationId: string;
            role: import(".prisma/client").$Enums.Role;
            email: string;
            fullName: string;
            verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
            mfaEnabled: boolean;
        } | null;
        maxAgeMs: number;
    }>;
    forgotPassword(dto: ForgotPasswordDto): Promise<{
        message: string;
    }>;
    resetPassword(dto: ResetPasswordDto): Promise<{
        reset: boolean;
    }>;
    me(req: {
        user: AuthUser;
    }): Promise<{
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
    updateMe(req: {
        user: AuthUser;
    }, dto: UpdateProfileDto): Promise<{
        id: string;
        organizationId: string;
        role: import(".prisma/client").$Enums.Role;
        email: string;
        fullName: string;
    }>;
    changePassword(req: {
        user: AuthUser;
    }, dto: ChangePasswordDto): Promise<{
        changed: boolean;
    }>;
    listSessions(req: {
        user: AuthUser;
    }): Promise<{
        id: string;
        createdAt: Date;
        ipAddress: string | null;
        userAgent: string | null;
        lastActiveAt: Date;
        expiresAt: Date;
    }[]>;
    revokeSession(req: {
        user: AuthUser;
    }, sessionId: string): Promise<{
        revoked: boolean;
    }>;
    revokeAllSessions(req: {
        user: AuthUser;
    }): Promise<{
        revokedCount: number;
    }>;
    setupMfa(req: {
        user: AuthUser;
    }): Promise<{
        secret: string;
        otpauthUri: string;
    }>;
    enableMfa(req: {
        user: AuthUser;
    }, dto: MfaCodeDto): Promise<{
        mfaEnabled: boolean;
    }>;
    verifyStepUp(req: {
        user: AuthUser;
    }, dto: MfaCodeDto): Promise<{
        verified: boolean;
        expiresInSeconds: number;
    }>;
    disableMfa(req: {
        user: AuthUser;
    }, dto: MfaCodeDto): Promise<{
        mfaEnabled: boolean;
    }>;
    logout(req: {
        user: AuthUser;
        headers?: Record<string, string | string[] | undefined>;
    }, body: {
        refreshToken?: string;
    } | undefined, res: Response): Promise<{
        revoked: boolean;
    }>;
}
export {};
