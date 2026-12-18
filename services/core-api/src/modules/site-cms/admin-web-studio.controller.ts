import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsArray, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { SiteCmsService, type SiteConfigPayload } from './site-cms.service';

class UpdateWebStudioDto {
  @IsOptional()
  @IsObject()
  promo?: SiteConfigPayload['promo'];

  @IsOptional()
  @IsObject()
  hero?: SiteConfigPayload['hero'];

  @IsOptional()
  @IsObject()
  merp500?: SiteConfigPayload['merp500'];

  @IsOptional()
  @IsArray()
  testimonials?: SiteConfigPayload['testimonials'];

  @IsOptional()
  @IsArray()
  faqs?: SiteConfigPayload['faqs'];

  @IsOptional()
  @IsObject()
  sections?: SiteConfigPayload['sections'];

  @IsOptional()
  @IsArray()
  categories?: SiteConfigPayload['categories'];

  @IsOptional()
  @IsObject()
  about?: SiteConfigPayload['about'];

  @IsOptional()
  @IsObject()
  contact?: SiteConfigPayload['contact'];
}

class UpdateFeedbackStatusDto {
  @IsIn(['PENDING', 'APPROVED', 'PUBLISHED', 'ARCHIVED'])
  status!: 'PENDING' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
}

class AdminReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text!: string;
}

class UpdateTicketStatusDto {
  @IsIn(['QUEUED', 'ACTIVE', 'RESOLVED'])
  status!: 'QUEUED' | 'ACTIVE' | 'RESOLVED';
}

@ApiTags('Admin Web Studio & Leads Inbox')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('admin')
export class AdminWebStudioController {
  constructor(private readonly siteCms: SiteCmsService) {}

  @Get('web-studio')
  getWebStudio(@Req() req: { user: AuthUser }) {
    return this.siteCms.getOrCreateSiteConfig(req.user.organizationId);
  }

  @Patch('web-studio')
  updateWebStudio(@Req() req: { user: AuthUser }, @Body() dto: UpdateWebStudioDto) {
    return this.siteCms.updateSiteConfig(req.user.organizationId, req.user.sub, dto);
  }

  @Get('leads/subscribers')
  listSubscribers(
    @Req() req: { user: AuthUser },
    @Query() query: PaginationQueryDto,
    @Query('q') q?: string,
  ) {
    return this.siteCms.listSubscribers(req.user.organizationId, query.page, query.limit, q);
  }

  @Get('leads/waitlist')
  listWaitlist(
    @Req() req: { user: AuthUser },
    @Query() query: PaginationQueryDto,
    @Query('q') q?: string,
  ) {
    return this.siteCms.listCourseWaitlist(req.user.organizationId, query.page, query.limit, q);
  }

  @Get('support/sessions')
  listSupportSessions(
    @Req() req: { user: AuthUser },
    @Query() query: PaginationQueryDto,
    @Query('status') status?: string,
  ) {
    return this.siteCms.listAdminSupportSessions(
      req.user.organizationId,
      status,
      query.page,
      query.limit,
    );
  }

  @Get('support/sessions/:sessionId/messages')
  listSupportMessages(@Param('sessionId') sessionId: string) {
    return this.siteCms.listSessionMessages(sessionId);
  }

  @Post('support/sessions/:sessionId/reply')
  replySupportSession(
    @Req() req: { user: AuthUser },
    @Param('sessionId') sessionId: string,
    @Body() dto: AdminReplyDto,
  ) {
    return this.siteCms.replyToSupportSession(
      req.user.organizationId,
      sessionId,
      req.user.sub,
      req.user.email,
      dto.text,
    );
  }

  @Patch('support/sessions/:sessionId/status')
  updateSupportStatus(
    @Req() req: { user: AuthUser },
    @Param('sessionId') sessionId: string,
    @Body() dto: UpdateTicketStatusDto,
  ) {
    return this.siteCms.updateSupportSessionStatus(
      req.user.organizationId,
      sessionId,
      req.user.sub,
      dto.status,
    );
  }

  @Get('feedback')
  listFeedback(
    @Req() req: { user: AuthUser },
    @Query() query: PaginationQueryDto,
    @Query('status') status?: string,
  ) {
    return this.siteCms.listAdminFeedback(req.user.organizationId, status, query.page, query.limit);
  }

  @Patch('feedback/:id')
  updateFeedbackStatus(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Body() dto: UpdateFeedbackStatusDto,
  ) {
    return this.siteCms.updateFeedbackStatus(req.user.organizationId, id, req.user.sub, dto.status);
  }
}
