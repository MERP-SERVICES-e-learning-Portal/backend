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
    refreshToken: string;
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
    register(dto: RegisterDto): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    login(dto: LoginDto, req: {
        ip?: string;
        headers?: Record<string, string | string[] | undefined>;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    refresh(dto: RefreshDto, req: {
        ip?: string;
        headers?: Record<string, string | string[] | undefined>;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    me(req: {
        user: AuthUser;
    }): Promise<{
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
    updateMe(req: {
        user: AuthUser;
    }, dto: UpdateProfileDto): Promise<{
        id: string;
        organizationId: string;
        email: string;
        fullName: string;
        role: import(".prisma/client").$Enums.Role;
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
    logout(req: {
        user: AuthUser;
    }, body?: {
        refreshToken?: string;
    }): Promise<{
        revoked: boolean;
    }>;
}
export {};
