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
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const bcrypt = require("bcryptjs");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const redis_service_1 = require("../../common/redis/redis.service");
let AuthService = class AuthService {
    prisma;
    jwtService;
    redis;
    constructor(prisma, jwtService, redis) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.redis = redis;
    }
    async register(input) {
        const org = await this.prisma.organization.upsert({
            where: { slug: input.organizationSlug },
            update: {},
            create: {
                slug: input.organizationSlug,
                name: input.organizationName || input.organizationSlug,
            },
        });
        const existing = await this.prisma.user.findUnique({
            where: { organizationId_email: { organizationId: org.id, email: input.email } },
        });
        if (existing) {
            throw new common_1.ConflictException('User already exists in this organization');
        }
        const passwordHash = await bcrypt.hash(input.password, 12);
        const user = await this.prisma.user.create({
            data: {
                organizationId: org.id,
                email: input.email,
                passwordHash,
                fullName: input.fullName,
                role: input.role || client_1.Role.STUDENT,
            },
        });
        return this.issueTokens(user.id, user.email, user.organizationId, user.role);
    }
    async login(organizationSlug, email, password) {
        const org = await this.prisma.organization.findUnique({ where: { slug: organizationSlug } });
        if (!org)
            throw new common_1.UnauthorizedException('Invalid credentials');
        const user = await this.prisma.user.findUnique({
            where: { organizationId_email: { organizationId: org.id, email } },
        });
        if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
            throw new common_1.UnauthorizedException('Invalid credentials');
        }
        return this.issueTokens(user.id, user.email, user.organizationId, user.role);
    }
    async logout(jti) {
        await this.redis.revokeToken(jti, 900);
        return { revoked: true };
    }
    async issueTokens(sub, email, organizationId, role) {
        const jti = (0, crypto_1.randomUUID)();
        const payload = { sub, email, organizationId, role, jti };
        const accessToken = await this.jwtService.signAsync(payload, {
            secret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
            expiresIn: process.env.JWT_ACCESS_TTL || '15m',
        });
        const refreshToken = await this.jwtService.signAsync({ ...payload, type: 'refresh' }, {
            secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
            expiresIn: process.env.JWT_REFRESH_TTL || '7d',
        });
        return { accessToken, refreshToken };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        redis_service_1.RedisService])
], AuthService);
//# sourceMappingURL=auth.service.js.map