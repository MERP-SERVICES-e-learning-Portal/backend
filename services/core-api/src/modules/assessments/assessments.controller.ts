import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsObject } from 'class-validator';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { AssessmentsService } from './assessments.service';

class SubmitAssessmentDto {
  @IsObject()
  answers!: Record<string, string>;
}

@ApiTags('Assessments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Post(':assessmentId/enrollments/:enrollmentId/submit')
  submit(
    @Param('assessmentId') assessmentId: string,
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: SubmitAssessmentDto,
  ) {
    return this.assessmentsService.submitAssessment(enrollmentId, assessmentId, dto.answers);
  }
}
