import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsDateString, IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { MarketingService } from './marketing.service';

class CreateCampaignDto {
  @IsString()
  title!: string;

  @IsString()
  subject!: string;

  @IsString()
  bodyHtml!: string;

  @IsOptional()
  @IsString()
  bodyText?: string;

  @IsIn(['ALL_STUDENTS', 'AT_RISK_LEARNERS', 'COURSE_ENROLLED', 'INGESTED_DOCUMENT'])
  audienceType!: 'ALL_STUDENTS' | 'AT_RISK_LEARNERS' | 'COURSE_ENROLLED' | 'INGESTED_DOCUMENT';

  @IsOptional()
  @IsObject()
  audienceConfigJson?: Record<string, unknown>;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}

@ApiTags('Email Marketing & Smart Document Ingestion')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('admin/marketing')
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  @Post('ingest/:storageObjectId')
  ingestDocument(@Req() req: { user: AuthUser }, @Param('storageObjectId') storageObjectId: string) {
    return this.marketing.ingestStorageDocument(req.user.organizationId, storageObjectId);
  }

  @Get('ingestions')
  listIngestions(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.marketing.listIngestions(req.user.organizationId, query.page, query.limit);
  }

  @Get('campaigns')
  listCampaigns(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.marketing.listCampaigns(req.user.organizationId, query.page, query.limit);
  }

  @Post('campaigns')
  createCampaign(@Req() req: { user: AuthUser }, @Body() dto: CreateCampaignDto) {
    return this.marketing.createCampaign(req.user.organizationId, req.user.sub, dto);
  }

  @Post('campaigns/:id/send')
  sendCampaign(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.marketing.sendCampaign(req.user.organizationId, id);
  }
}
