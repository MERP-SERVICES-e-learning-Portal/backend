import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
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

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    const token = header.slice(7);
    try {
      const payload = await this.jwtService.verifyAsync<AuthUser>(token, {
        secret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
      });
      if (payload.jti && (await this.redis.isTokenRevoked(payload.jti))) {
        throw new UnauthorizedException('Token has been revoked');
      }
      if (await this.redis.isUserSuspended(payload.sub)) {
        throw new UnauthorizedException('Account has been suspended');
      }
      if (payload.idleCheck && payload.jti) {
        const idleTtl = Math.max(60, Number(process.env.SESSION_IDLE_TTL_SECONDS || 1800));
        const activeKey = `session:active:${payload.jti}`;
        const active = await this.redis.client.get(activeKey);
        if (!active) {
          throw new UnauthorizedException('Session expired due to inactivity');
        }
        await this.redis.client.expire(activeKey, idleTtl).catch(() => undefined);
      }
      if (
        (payload.role === Role.INSTRUCTOR || payload.role === Role.ORG_ADMIN) &&
        payload.verificationStatus !== VerificationStatus.VERIFIED
      ) {
        const cachedVerified = await this.redis.client.get(`user:verified:${payload.sub}`);
        if (cachedVerified === '1') {
          payload.verificationStatus = VerificationStatus.VERIFIED;
        }
      }
      req.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }
    const { user } = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!user || !requiredRoles.includes(user.role)) {
      return false;
    }
    if (
      (user.role === Role.INSTRUCTOR || user.role === Role.ORG_ADMIN) &&
      user.verificationStatus !== VerificationStatus.VERIFIED
    ) {
      throw new ForbiddenException('Account verification by Super Admin is required');
    }
    return true;
  }
}
