import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role, VerificationStatus } from '@prisma/client';
import { RedisService } from '../redis/redis.service';
export interface AuthUser {
    sub: string;
    email: string;
    organizationId: string;
    role: Role;
    verificationStatus?: VerificationStatus;
    idleCheck?: boolean;
    jti: string;
}
export declare const ROLES_KEY = "roles";
export declare const Roles: (...roles: Role[]) => import("@nestjs/common").CustomDecorator<string>;
export declare class JwtAuthGuard implements CanActivate {
    private readonly jwtService;
    private readonly redis;
    constructor(jwtService: JwtService, redis: RedisService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
export declare class RolesGuard implements CanActivate {
    private readonly reflector;
    constructor(reflector: Reflector);
    canActivate(context: ExecutionContext): boolean;
}
