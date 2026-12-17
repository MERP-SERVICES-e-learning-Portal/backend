import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BackupTrigger, Role } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { ApiKeysService } from './api-keys.service';
import { PlatformOpsService } from './platform-ops.service';
import { PresenceService } from './presence.service';
import { WebhooksService } from './webhooks.service';

class CreateWebhookDto {
  @IsUrl({ require_tld: false })
  url!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  events!: string[];
}

class ToggleWebhookDto {
  @IsBoolean()
  isActive!: boolean;
}

class CreateApiKeyDto {
  @IsString()
  name!: string;

  @IsArray()
  @IsString({ each: true })
  scopes!: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  expiresInDays?: number;
}

class HeartbeatDto {
  @IsOptional()
  @IsString()
  courseId?: string;
}

@ApiTags('Platform Operations (Super Admin)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('platform')
export class PlatformOpsController {
  constructor(
    private readonly platformOps: PlatformOpsService,
    private readonly webhooks: WebhooksService,
    private readonly apiKeys: ApiKeysService,
    private readonly presence: PresenceService,
  ) {}

  @Post('presence/heartbeat')
  heartbeat(@Req() req: { user: AuthUser }, @Body() dto: HeartbeatDto) {
    return this.presence
      .heartbeat(req.user.organizationId, req.user.sub, dto.courseId)
      .then(() => ({ ok: true }));
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('presence')
  getLivePresence(@Req() req: { user: AuthUser }) {
    return this.presence.getLivePresence(req.user.organizationId);
  }

  @Roles(Role.SUPER_ADMIN)
  @Get('telemetry')
  getTelemetry() {
    return this.platformOps.getSystemTelemetry();
  }

  @Roles(Role.SUPER_ADMIN)
  @Get('backups')
  listBackups(@Query() query: PaginationQueryDto) {
    return this.platformOps.listBackups(query.page, query.limit);
  }

  @Roles(Role.SUPER_ADMIN)
  @Post('backups')
  triggerBackup() {
    return this.platformOps.runDatabaseBackup(BackupTrigger.MANUAL);
  }

  @Roles(Role.SUPER_ADMIN)
  @Get('backups/:backupId/download')
  getBackupDownload(@Param('backupId') backupId: string) {
    return this.platformOps.getBackupDownloadUrl(backupId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('webhooks')
  listWebhooks(@Req() req: { user: AuthUser }) {
    return this.webhooks.listEndpoints(req.user.organizationId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('webhooks')
  createWebhook(@Req() req: { user: AuthUser }, @Body() dto: CreateWebhookDto) {
    return this.webhooks.createEndpoint(req.user.organizationId, dto);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch('webhooks/:endpointId')
  toggleWebhook(
    @Req() req: { user: AuthUser },
    @Param('endpointId') endpointId: string,
    @Body() dto: ToggleWebhookDto,
  ) {
    return this.webhooks.toggleEndpoint(req.user.organizationId, endpointId, dto.isActive);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Delete('webhooks/:endpointId')
  deleteWebhook(@Req() req: { user: AuthUser }, @Param('endpointId') endpointId: string) {
    return this.webhooks.deleteEndpoint(req.user.organizationId, endpointId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('webhooks/deliveries')
  listWebhookDeliveries(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.webhooks.listDeliveries(req.user.organizationId, query.page, query.limit);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('api-keys')
  listApiKeys(@Req() req: { user: AuthUser }) {
    return this.apiKeys.listApiKeys(req.user.organizationId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('api-keys')
  createApiKey(@Req() req: { user: AuthUser }, @Body() dto: CreateApiKeyDto) {
    return this.apiKeys.createApiKey(req.user.organizationId, dto);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Delete('api-keys/:keyId')
  revokeApiKey(@Req() req: { user: AuthUser }, @Param('keyId') keyId: string) {
    return this.apiKeys.revokeApiKey(req.user.organizationId, keyId);
  }
}
