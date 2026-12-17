import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsIn, IsOptional, IsString } from 'class-validator';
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
}
