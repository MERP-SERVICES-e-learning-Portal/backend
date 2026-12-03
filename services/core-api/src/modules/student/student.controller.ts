import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, VerificationStatus } from '@prisma/client';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Student Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.STUDENT, Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('student')
export class StudentController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('dashboard')
  async dashboard(@Req() req: { user: AuthUser }) {
    const [user, enrollments] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: req.user.sub },
        select: {
          id: true,
          fullName: true,
          email: true,
          verificationStatus: true,
          emailVerifiedAt: true,
        },
      }),
      this.prisma.enrollment.findMany({
        where: { userId: req.user.sub },
        include: {
          course: { select: { id: true, title: true, slug: true } },
          certificate: { select: { verificationHash: true, issuedAt: true } },
        },
        orderBy: { lastActivityAt: 'desc' },
      }),
    ]);

    return {
      user,
      requiresVerification: user?.verificationStatus !== VerificationStatus.VERIFIED,
      activeEnrollmentsCount: enrollments.length,
      completedCount: enrollments.filter((e) => e.status === 'COMPLETED').length,
      enrollments,
    };
  }
}
