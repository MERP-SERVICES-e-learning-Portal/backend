import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsObject, IsString } from 'class-validator';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { QUEUE_NAMES, RedisService } from '../../common/redis/redis.service';
import { AutomationService } from './automation.service';

class CreateRuleDto {
  @IsString()
  trigger!: string;

  @IsString()
  actionType!: string;

  @IsObject()
  configJson!: Record<string, unknown>;
}

class ToggleRuleDto {
  @IsBoolean()
  isActive!: boolean;
}

@ApiTags('Smart Automation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('automation')
export class AutomationController {
  constructor(
    private readonly automationService: AutomationService,
    private readonly redis: RedisService,
  ) {}

  @Get('dlq')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  async listDeadLetterJobs() {
    const dlq = this.redis.queues[QUEUE_NAMES.DEAD_LETTER];
    const jobs = await dlq.getJobs(['waiting', 'delayed', 'failed'], 0, 49);
    return jobs.map((j) => ({ id: j.id, name: j.name, data: j.data, timestamp: j.timestamp }));
  }

  @Post('courses/:courseId/rules')
  createRule(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: CreateRuleDto,
  ) {
    return this.automationService.createRule(req.user.organizationId, courseId, {
      ...dto,
      configJson: dto.configJson as never,
    });
  }

  @Get('courses/:courseId/rules')
  listRules(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.automationService.listCourseRules(req.user.organizationId, courseId);
  }

  @Patch('rules/:ruleId/toggle')
  toggleRule(
    @Req() req: { user: AuthUser },
    @Param('ruleId') ruleId: string,
    @Body() dto: ToggleRuleDto,
  ) {
    return this.automationService.toggleRule(req.user.organizationId, ruleId, dto.isActive);
  }
}
