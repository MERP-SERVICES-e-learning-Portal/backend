import { Controller, Get, NotFoundException, Param, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EnrollmentStatus, Role } from '@prisma/client';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('courses/:courseId')
  async courseAnalytics(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, organizationId: req.user.organizationId },
    });
    if (!course) throw new NotFoundException('Course not found');

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [totalEnrollments, completedCount, activeLast7Days, avgProgressAgg] = await Promise.all([
      this.prisma.enrollment.count({ where: { courseId } }),
      this.prisma.enrollment.count({ where: { courseId, status: EnrollmentStatus.COMPLETED } }),
      this.prisma.enrollment.count({
        where: { courseId, lastActivityAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.enrollment.aggregate({
        where: { courseId },
        _avg: { progressPct: true },
      }),
    ]);

    return {
      courseId,
      totalEnrollments,
      completedCount,
      completionRatePct:
        totalEnrollments > 0 ? Math.round((completedCount / totalEnrollments) * 100) : 0,
      averageProgressPct: Math.round(avgProgressAgg._avg.progressPct ?? 0),
      activeLast7Days,
    };
  }
}
