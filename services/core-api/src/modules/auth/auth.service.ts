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

  async refresh(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        organizationId: string;
        role: Role;
        jti: string;
        type?: string;
      }>(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
      });

      if (payload.type !== 'refresh' || (payload.jti && (await this.redis.isTokenRevoked(payload.jti)))) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Rotate: revoke previous refresh token JTI
      if (payload.jti) {
        await this.redis.revokeToken(payload.jti, 7 * 24 * 3600);
      }

      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || !user.isActive) {
        throw new UnauthorizedException('Account inactive');
      }

      return this.issueTokens(user.id, user.email, user.organizationId, user.role);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        organizationId: true,
        createdAt: true,
        organization: { select: { name: true, slug: true } },
      },
    });
    if (!user) throw new UnauthorizedException('User not found');
    return user;
  }

  async updateProfile(userId: string, fullName: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { fullName },
      select: { id: true, email: true, fullName: true, role: true, organizationId: true },
    });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    return { changed: true };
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
