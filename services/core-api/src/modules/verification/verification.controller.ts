import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { AuthUser, JwtAuthGuard } from '../../common/guards/auth.guard';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { VerificationService } from './verification.service';

class ConfirmOtpDto {
  @IsString()
  @Length(6, 6)
  otp!: string;
}

class PresignKycDto {
  @IsString()
  filename!: string;

  @IsString()
  mimeType!: string;
}

class SubmitKycDto {
  @IsString()
  documentType!: string;

  @IsString()
  documentNumber!: string;

  @IsString()
  s3DocumentKey!: string;
}

@ApiTags('User Verification & KYC')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RateLimitGuard)
@Controller('verification')
export class VerificationController {
  constructor(private readonly verificationService: VerificationService) {}

  @Get('status')
  getStatus(@Req() req: { user: AuthUser }) {
    return this.verificationService.getMyStatus(req.user.sub);
  }

  @RateLimit(5, 60)
  @Post('email/request')
  requestEmailOtp(@Req() req: { user: AuthUser }) {
    return this.verificationService.requestEmailOtp(
      req.user.organizationId,
      req.user.sub,
      req.user.email,
    );
  }

  @RateLimit(10, 60)
  @Post('email/confirm')
  confirmEmailOtp(@Req() req: { user: AuthUser }, @Body() dto: ConfirmOtpDto) {
    return this.verificationService.confirmEmailOtp(req.user.sub, dto.otp);
  }

  @Post('identity/presign')
  presignKyc(@Req() req: { user: AuthUser }, @Body() dto: PresignKycDto) {
    return this.verificationService.presignKycUpload(
      req.user.organizationId,
      req.user.sub,
      dto.filename,
      dto.mimeType,
    );
  }

  @Post('identity/submit')
  submitKyc(@Req() req: { user: AuthUser }, @Body() dto: SubmitKycDto) {
    return this.verificationService.submitIdentityKyc(req.user.organizationId, req.user.sub, dto);
  }
}
