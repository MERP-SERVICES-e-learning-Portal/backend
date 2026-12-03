import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';
import { AuthUser, JwtAuthGuard } from '../../common/guards/auth.guard';
import { EnrollmentsService } from './enrollments.service';

class HeartbeatDto {
  @IsInt()
  @Min(0)
  watchedSeconds!: number;
}

@ApiTags('Enrollments & Progress')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post('courses/:courseId')
  enroll(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.enrollmentsService.enroll(req.user.sub, courseId);
  }

  @Post(':enrollmentId/lessons/:lessonId/heartbeat')
  heartbeat(
    @Param('enrollmentId') enrollmentId: string,
    @Param('lessonId') lessonId: string,
    @Body() dto: HeartbeatDto,
  ) {
    return this.enrollmentsService.recordProgress(enrollmentId, lessonId, dto.watchedSeconds);
  }
}
