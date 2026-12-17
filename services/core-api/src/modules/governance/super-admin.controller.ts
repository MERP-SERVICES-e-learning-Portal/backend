import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { GovernanceService } from './governance.service';

class DecideApprovalDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  decisionNote?: string;
}

class UpdateUserRoleDto {
  @IsEnum(Role)
  role!: Role;
}

@ApiTags('Super Admin Portal (Checker)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
@Controller('super-admin')
export class SuperAdminController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Get('approvals/pending')
  listPendingApprovals(@Req() req: { user: AuthUser }) {
    return this.governanceService.listPendingApprovals(req.user.organizationId);
  }

  @Post('approvals/:approvalId/decide')
  decideApproval(
    @Req() req: { user: AuthUser },
    @Param('approvalId') approvalId: string,
    @Body() dto: DecideApprovalDto,
  ) {
    return this.governanceService.decideApprovalRequest({
      organizationId: req.user.organizationId,
      checkerId: req.user.sub,
      approvalId,
      decision: dto.decision,
      decisionNote: dto.decisionNote,
    });
  }

  @Get('audit-logs')
  listAuditLogs(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listAuditLogs(req.user.organizationId, query.page, query.limit);
  }

  @Get('users')
  listUsers(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listPortalUsers(req.user.organizationId, query.page, query.limit, query.q);
  }

  @Patch('users/:userId/role')
  updateUserRole(
    @Req() req: { user: AuthUser },
    @Param('userId') userId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.governanceService.updateUserRole(req.user.organizationId, req.user.sub, userId, dto.role);
  }
}
