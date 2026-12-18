import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';
import { AuthUser, JwtAuthGuard } from '../../common/guards/auth.guard';
import { EnrollmentsService } from './enrollments.service';

class HeartbeatDto {
  @IsInt()
  @Min(0)
  watchedSeconds!: number;

  @IsOptional()
  @IsBoolean()
  completed?: boolean;
}

@ApiTags('Enrollments & Progress')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Get('my')
  listMine(@Req() req: { user: AuthUser }) {
    return this.enrollmentsService.listMyEnrollments(req.user.sub);
  }

  @Get(':enrollmentId')
  getDetail(@Req() req: { user: AuthUser }, @Param('enrollmentId') enrollmentId: string) {
    return this.enrollmentsService.getEnrollmentDetail(req.user.sub, enrollmentId);
  }

  @Post('courses/:courseId')
  enroll(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.enrollmentsService.enroll(req.user.organizationId, req.user.sub, courseId);
  }

  @Post(':enrollmentId/lessons/:lessonId/heartbeat')
  heartbeat(
    @Req() req: { user: AuthUser },
    @Param('enrollmentId') enrollmentId: string,
    @Param('lessonId') lessonId: string,
    @Body() dto: HeartbeatDto,
  ) {
    return this.enrollmentsService.recordProgress(
      req.user.sub,
      enrollmentId,
      lessonId,
      dto.watchedSeconds,
      dto.completed,
    );
  }
}
