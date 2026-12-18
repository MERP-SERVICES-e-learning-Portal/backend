import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { SiteCmsService } from './site-cms.service';

class SubscribeNewsletterDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  interest?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  organization?: string;
}

class CreateSupportSessionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  topic!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  organization?: string;
}

class SupportMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text!: string;
}

class CourseWaitlistDto {
  @IsOptional()
  @IsString()
  courseId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  courseTitle!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  email!: string;
}

class SubmitFeedbackDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  role?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  track?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsString()
  @MinLength(8)
  @MaxLength(1500)
  quote!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;
}

@ApiTags('Public Site CMS & Lead Capture')
@UseGuards(RateLimitGuard)
@Controller('public')
export class PublicSiteController {
  constructor(private readonly siteCms: SiteCmsService) {}

  @Get('site-config')
  async getSiteConfig(@Query('org') org?: string) {
    const orgId = await this.siteCms.resolveOrganizationId(org);
    return this.siteCms.getOrCreateSiteConfig(orgId);
  }

  @RateLimit(15, 60)
  @Post('newsletter')
  async subscribe(@Body() dto: SubscribeNewsletterDto, @Query('org') org?: string) {
    const orgId = await this.siteCms.resolveOrganizationId(org);
    return this.siteCms.subscribeNewsletter(orgId, dto.email, dto.interest, dto.source);
  }

  @RateLimit(10, 60)
  @Post('support/sessions')
  async createSupportSession(@Body() dto: CreateSupportSessionDto, @Query('org') org?: string) {
    const orgId = await this.siteCms.resolveOrganizationId(org);
    return this.siteCms.createSupportSession(orgId, dto);
  }

  @Get('support/sessions/:sessionId/messages')
  listMessages(@Param('sessionId') sessionId: string) {
    return this.siteCms.listSessionMessages(sessionId);
  }

  @RateLimit(20, 60)
  @Post('support/sessions/:sessionId/messages')
  sendMessage(@Param('sessionId') sessionId: string, @Body() dto: SupportMessageDto) {
    return this.siteCms.addUserMessage(sessionId, dto.text);
  }

  @RateLimit(15, 60)
  @Post('courses/waitlist')
  async registerWaitlist(@Body() dto: CourseWaitlistDto, @Query('org') org?: string) {
    const orgId = await this.siteCms.resolveOrganizationId(org);
    return this.siteCms.registerCourseWaitlist(orgId, dto);
  }

  @RateLimit(10, 60)
  @Post('feedback')
  async submitFeedback(@Body() dto: SubmitFeedbackDto, @Query('org') org?: string) {
    const orgId = await this.siteCms.resolveOrganizationId(org);
    return this.siteCms.submitFeedback(orgId, dto);
  }
}
