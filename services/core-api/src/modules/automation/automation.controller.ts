import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsObject, IsString } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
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
  constructor(private readonly automationService: AutomationService) {}

  @Post('courses/:courseId/rules')
  createRule(@Param('courseId') courseId: string, @Body() dto: CreateRuleDto) {
    return this.automationService.createRule(courseId, {
      ...dto,
      configJson: dto.configJson as never,
    });
  }

  @Get('courses/:courseId/rules')
  listRules(@Param('courseId') courseId: string) {
    return this.automationService.listCourseRules(courseId);
  }

  @Patch('rules/:ruleId/toggle')
  toggleRule(@Param('ruleId') ruleId: string, @Body() dto: ToggleRuleDto) {
    return this.automationService.toggleRule(ruleId, dto.isActive);
  }
}
