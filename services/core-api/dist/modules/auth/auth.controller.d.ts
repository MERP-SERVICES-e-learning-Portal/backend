import { Role } from '@prisma/client';
import { AuthUser } from '../../common/guards/auth.guard';
import { AuthService } from './auth.service';
declare class RegisterDto {
    organizationSlug: string;
    organizationName?: string;
    email: string;
    password: string;
    fullName: string;
    role?: Role;
}
declare class LoginDto {
    organizationSlug: string;
    email: string;
    password: string;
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
    logout(req: {
        user: AuthUser;
    }): Promise<{
        revoked: boolean;
    }>;
}
export {};
