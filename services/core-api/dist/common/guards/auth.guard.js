"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RolesGuard = exports.JwtAuthGuard = exports.Roles = exports.ROLES_KEY = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const redis_service_1 = require("../redis/redis.service");
exports.ROLES_KEY = 'roles';
const Roles = (...roles) => (0, common_1.SetMetadata)(exports.ROLES_KEY, roles);
exports.Roles = Roles;
let JwtAuthGuard = class JwtAuthGuard {
    jwtService;
    redis;
    constructor(jwtService, redis) {
        this.jwtService = jwtService;
        this.redis = redis;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        const header = req.headers.authorization;
        if (!header?.startsWith('Bearer ')) {
            throw new common_1.UnauthorizedException('Missing Bearer token');
        }
        const token = header.slice(7);
        try {
            const payload = await this.jwtService.verifyAsync(token, {
                secret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
            });
            if (payload.jti && (await this.redis.isTokenRevoked(payload.jti))) {
                throw new common_1.UnauthorizedException('Token has been revoked');
            }
            if (await this.redis.isUserSuspended(payload.sub)) {
                throw new common_1.UnauthorizedException('Account has been suspended');
            }
            if (payload.idleCheck && payload.jti) {
                const idleTtl = Math.max(60, Number(process.env.SESSION_IDLE_TTL_SECONDS || 1800));
                const activeKey = `session:active:${payload.jti}`;
                const active = await this.redis.client.get(activeKey);
                if (!active) {
                    throw new common_1.UnauthorizedException('Session expired due to inactivity');
                }
                await this.redis.client.expire(activeKey, idleTtl).catch(() => undefined);
            }
            if ((payload.role === client_1.Role.INSTRUCTOR || payload.role === client_1.Role.ORG_ADMIN) &&
                payload.verificationStatus !== client_1.VerificationStatus.VERIFIED) {
                const cachedVerified = await this.redis.client.get(`user:verified:${payload.sub}`);
                if (cachedVerified === '1') {
                    payload.verificationStatus = client_1.VerificationStatus.VERIFIED;
                }
            }
            req.user = payload;
            return true;
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired token');
        }
    }
};
exports.JwtAuthGuard = JwtAuthGuard;
exports.JwtAuthGuard = JwtAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        redis_service_1.RedisService])
], JwtAuthGuard);
let RolesGuard = class RolesGuard {
    reflector;
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const requiredRoles = this.reflector.getAllAndOverride(exports.ROLES_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);
        if (!requiredRoles || requiredRoles.length === 0) {
            return true;
        }
        const { user } = context.switchToHttp().getRequest();
        if (!user || !requiredRoles.includes(user.role)) {
            return false;
        }
        if ((user.role === client_1.Role.INSTRUCTOR || user.role === client_1.Role.ORG_ADMIN) &&
            user.verificationStatus !== client_1.VerificationStatus.VERIFIED) {
            throw new common_1.ForbiddenException('Account verification by Super Admin is required');
        }
        return true;
    }
};
exports.RolesGuard = RolesGuard;
exports.RolesGuard = RolesGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], RolesGuard);
//# sourceMappingURL=auth.guard.js.map