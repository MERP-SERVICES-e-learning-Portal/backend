import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GovernanceActionType, Role } from '@prisma/client';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { AutomationService } from '../automation/automation.service';
import { GovernanceService } from './governance.service';

class ReasonDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('Admin Portal (Maker)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly governanceService: GovernanceService,
    private readonly automationService: AutomationService,
  ) {}

  @Get('dashboard')
  getDashboard(@Req() req: { user: AuthUser }) {
    return this.governanceService.getAdminDashboard(req.user.organizationId);
  }

  @Get('courses')
  listOrgCourses(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listOrgCourses(
      req.user.organizationId,
      query.page,
      query.limit,
      query.q,
    );
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('students')
  listStudents(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listStudents(
      req.user.organizationId,
      query.page,
      query.limit,
      query.q,
    );
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('students/:userId')
  getStudentDetail(@Req() req: { user: AuthUser }, @Param('userId') userId: string) {
    return this.governanceService.getStudentDetail(req.user.organizationId, userId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('certificates')
  listCertificates(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listCertificates(
      req.user.organizationId,
      query.page,
      query.limit,
    );
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('mail-logs')
  listMailLogs(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listMailLogs(
      req.user.organizationId,
      query.page,
      query.limit,
    );
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('engagement/at-risk')
  listAtRisk(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.governanceService.listAtRiskEnrollments(
      req.user.organizationId,
      query.page,
      query.limit,
    );
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('engagement/:enrollmentId/nudge')
  nudgeLearner(@Req() req: { user: AuthUser }, @Param('enrollmentId') enrollmentId: string) {
    return this.automationService.sendManualPriorityNudge(req.user.organizationId, enrollmentId);
  }

  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('verifications/pending')
  listPendingVerifications(@Req() req: { user: AuthUser }) {
    return this.governanceService.listPendingVerifications(req.user.organizationId);
  }

  @Post('verifications/:verificationId/request-approve')
  requestApproveKyc(
    @Req() req: { user: AuthUser },
    @Param('verificationId') verificationId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.governanceService.createApprovalRequest({
      organizationId: req.user.organizationId,
      makerId: req.user.sub,
      actionType: GovernanceActionType.APPROVE_USER_KYC,
      targetResourceId: verificationId,
      payloadJson: { verificationId },
      reason: dto.reason,
    });
  }

  @Post('courses/:courseId/request-publish')
  requestPublishCourse(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.governanceService.createApprovalRequest({
      organizationId: req.user.organizationId,
      makerId: req.user.sub,
      actionType: GovernanceActionType.PUBLISH_COURSE,
      targetResourceId: courseId,
      payloadJson: { courseId },
      reason: dto.reason,
    });
  }

  @Post('courses/:courseId/request-archive')
  requestArchiveCourse(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.governanceService.createApprovalRequest({
      organizationId: req.user.organizationId,
      makerId: req.user.sub,
      actionType: GovernanceActionType.ARCHIVE_COURSE,
      targetResourceId: courseId,
      payloadJson: { courseId },
      reason: dto.reason,
    });
  }

  @Post('users/:userId/request-suspend')
  requestSuspendUser(
    @Req() req: { user: AuthUser },
    @Param('userId') userId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.governanceService.createApprovalRequest({
      organizationId: req.user.organizationId,
      makerId: req.user.sub,
      actionType: GovernanceActionType.SUSPEND_USER,
      targetResourceId: userId,
      payloadJson: { userId },
      reason: dto.reason,
    });
  }
}
