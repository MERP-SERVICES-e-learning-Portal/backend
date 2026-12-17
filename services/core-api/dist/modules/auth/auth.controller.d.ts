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
    login(dto: LoginDto): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    refresh(dto: RefreshDto): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    me(req: {
        user: AuthUser;
    }): Promise<{
        id: string;
        organizationId: string;
        createdAt: Date;
        organization: {
            name: string;
            slug: string;
        };
        role: import(".prisma/client").$Enums.Role;
        verificationStatus: import(".prisma/client").$Enums.VerificationStatus;
        email: string;
        fullName: string;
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
    logout(req: {
        user: AuthUser;
    }, body?: {
        refreshToken?: string;
    }): Promise<{
        revoked: boolean;
    }>;
}
export {};
