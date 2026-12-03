import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) {}

  async register(input: {
    organizationSlug: string;
    organizationName?: string;
    email: string;
    password: string;
    fullName: string;
    role?: Role;
  }) {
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
      throw new ConflictException('User already exists in this organization');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await this.prisma.user.create({
      data: {
        organizationId: org.id,
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        role: input.role || Role.STUDENT,
      },
    });

    return this.issueTokens(user.id, user.email, user.organizationId, user.role);
  }

  async login(organizationSlug: string, email: string, password: string) {
    const org = await this.prisma.organization.findUnique({ where: { slug: organizationSlug } });
    if (!org) throw new UnauthorizedException('Invalid credentials');

    const user = await this.prisma.user.findUnique({
      where: { organizationId_email: { organizationId: org.id, email } },
    });
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueTokens(user.id, user.email, user.organizationId, user.role);
  }

  async logout(jti: string): Promise<{ revoked: boolean }> {
    await this.redis.revokeToken(jti, 900);
    return { revoked: true };
  }

  private async issueTokens(
    sub: string,
    email: string,
    organizationId: string,
    role: Role,
  ) {
    const jti = randomUUID();
    const payload = { sub, email, organizationId, role, jti };
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
      expiresIn: process.env.JWT_ACCESS_TTL || '15m',
    });
    const refreshToken = await this.jwtService.signAsync(
      { ...payload, type: 'refresh' },
      {
        secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
        expiresIn: process.env.JWT_REFRESH_TTL || '7d',
      },
    );
    return { accessToken, refreshToken };
  }
}
