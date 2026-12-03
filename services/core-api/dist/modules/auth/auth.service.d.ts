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
        organizationSlug: string;
        organizationName?: string;
        email: string;
        password: string;
        fullName: string;
        role?: Role;
    }): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    login(organizationSlug: string, email: string, password: string): Promise<{
        accessToken: string;
        refreshToken: string;
    }>;
    logout(jti: string): Promise<{
        revoked: boolean;
    }>;
    private issueTokens;
}
