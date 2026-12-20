import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuthUser, JwtAuthGuard } from '../../common/guards/auth.guard';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { AuthService } from './auth.service';

class RegisterDto {
  @IsOptional()
  @IsString()
  organizationSlug?: string;

  @IsOptional()
  @IsString()
  organizationName?: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  fullName!: string;

  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}

class LoginDto {
  @IsOptional()
  @IsString()
  organizationSlug?: string;

  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

class RefreshDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

class ForgotPasswordDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  organizationSlug?: string;
}

class ResetPasswordDto {
  @IsString()
  token!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

const REFRESH_COOKIE = 'merp_refresh';

function parseCookieValue(header: string | string[] | undefined, name: string): string | undefined {
  const raw = Array.isArray(header) ? header.join('; ') : header;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

class MfaCodeDto {
  @IsString()
  code!: string;
}

function setRefreshCookie(res: Response, token: string, maxAgeMs = 7 * 24 * 60 * 60 * 1000): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
  });
}

function clearRefreshCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/api/v1/auth',
  });
}

class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  fullName!: string;
}

class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

@ApiTags('Auth')
@UseGuards(RateLimitGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @RateLimit(10, 60)
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const session = await this.authService.register(dto);
    setRefreshCookie(res, session.refreshToken, session.maxAgeMs);
    return session;
  }

  @RateLimit(10, 60)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: { ip?: string; headers?: Record<string, string | string[] | undefined> },
    @Res({ passthrough: true }) res: Response,
  ) {
    const ua = req.headers?.['user-agent'];
    const session = await this.authService.login(dto.email, dto.password, dto.organizationSlug, {
      ipAddress: req.ip,
      userAgent: Array.isArray(ua) ? ua[0] : ua,
    });
    setRefreshCookie(res, session.refreshToken, session.maxAgeMs);
    return session;
  }

  @RateLimit(20, 60)
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: { ip?: string; headers?: Record<string, string | string[] | undefined> },
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieToken = parseCookieValue(req.headers?.cookie, REFRESH_COOKIE);
    const token = cookieToken || dto.refreshToken;
    if (!token) throw new UnauthorizedException('Missing refresh token');
    const ua = req.headers?.['user-agent'];
    const session = await this.authService.refresh(token, {
      ipAddress: req.ip,
      userAgent: Array.isArray(ua) ? ua[0] : ua,
    });
    setRefreshCookie(res, session.refreshToken, session.maxAgeMs);
    return session;
  }

  @RateLimit(5, 60)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto.email, dto.organizationSlug);
  }

  @RateLimit(5, 60)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.confirmPasswordReset(dto.token, dto.newPassword);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: { user: AuthUser }) {
    return this.authService.getProfile(req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateMe(@Req() req: { user: AuthUser }, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(req.user.sub, dto.fullName);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(@Req() req: { user: AuthUser }, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.user.sub, dto.currentPassword, dto.newPassword);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  listSessions(@Req() req: { user: AuthUser }) {
    return this.authService.listSessions(req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:sessionId')
  revokeSession(@Req() req: { user: AuthUser }, @Param('sessionId') sessionId: string) {
    return this.authService.revokeSession(req.user.sub, sessionId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('sessions/revoke-all')
  revokeAllSessions(@Req() req: { user: AuthUser }) {
    return this.authService.revokeAllSessions(req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup')
  setupMfa(@Req() req: { user: AuthUser }) {
    return this.authService.setupMfa(req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable')
  enableMfa(@Req() req: { user: AuthUser }, @Body() dto: MfaCodeDto) {
    return this.authService.enableMfa(req.user.sub, dto.code);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/verify-stepup')
  verifyStepUp(@Req() req: { user: AuthUser }, @Body() dto: MfaCodeDto) {
    return this.authService.verifyMfaStepUp(req.user.sub, req.user.jti, dto.code);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable')
  disableMfa(@Req() req: { user: AuthUser }, @Body() dto: MfaCodeDto) {
    return this.authService.disableMfa(req.user.sub, dto.code);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @Req() req: { user: AuthUser; headers?: Record<string, string | string[] | undefined> },
    @Body() body: { refreshToken?: string } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieToken = parseCookieValue(req.headers?.cookie, REFRESH_COOKIE);
    clearRefreshCookie(res);
    return this.authService.logout(req.user.jti, cookieToken || body?.refreshToken);
  }
}
