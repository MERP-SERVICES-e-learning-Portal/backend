import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AssessmentType, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { RateLimit } from '../../common/guards/rate-limit.guard';
import { AssessmentsService } from './assessments.service';

class QuestionDto {
  @IsString()
  prompt!: string;

  @IsOptional()
  optionsJson?: Record<string, unknown> | string[];

  @IsOptional()
  @IsString()
  correctAnswer?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  points?: number;
}

class CreateAssessmentDto {
  @IsString()
  title!: string;

  @IsEnum(AssessmentType)
  type!: AssessmentType;

  @IsOptional()
  @IsInt()
  @Min(1)
  passingScore?: number;

  @IsOptional()
  @IsObject()
  rubricJson?: Record<string, unknown>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionDto)
  questions!: QuestionDto[];
}

class SubmitAssessmentDto {
  @IsObject()
  answers!: Record<string, string>;
}

@ApiTags('Assessments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('lessons/:lessonId')
  create(
    @Req() req: { user: AuthUser },
    @Param('lessonId') lessonId: string,
    @Body() dto: CreateAssessmentDto,
  ) {
    return this.assessmentsService.createAssessment(req.user.organizationId, lessonId, {
      ...dto,
      rubricJson: dto.rubricJson as never,
      questions: dto.questions.map((q) => ({ ...q, optionsJson: q.optionsJson as never })),
    });
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('lessons/:lessonId/ai-generate')
  aiGenerate(@Req() req: { user: AuthUser }, @Param('lessonId') lessonId: string) {
    return this.assessmentsService.aiGenerateQuizForLesson(req.user.organizationId, lessonId, 5);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('courses/:courseId')
  listForCourse(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.assessmentsService.listCourseAssessments(req.user.organizationId, courseId);
  }

  @Get('courses/:courseId/student')
  listForStudentCourse(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.assessmentsService.listCourseAssessmentsForStudent(
      req.user.organizationId,
      courseId,
    );
  }

  @Get(':assessmentId')
  getForStudent(@Req() req: { user: AuthUser }, @Param('assessmentId') assessmentId: string) {
    return this.assessmentsService.getAssessmentForStudent(
      req.user.organizationId,
      assessmentId,
    );
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get(':assessmentId/submissions')
  listSubmissions(@Req() req: { user: AuthUser }, @Param('assessmentId') assessmentId: string) {
    return this.assessmentsService.listSubmissions(req.user.organizationId, assessmentId);
  }

  @RateLimit(10, 60)
  @Post(':assessmentId/enrollments/:enrollmentId/submit')
  submit(
    @Req() req: { user: AuthUser },
    @Param('assessmentId') assessmentId: string,
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: SubmitAssessmentDto,
  ) {
    return this.assessmentsService.submitAssessment(
      req.user.sub,
      enrollmentId,
      assessmentId,
      dto.answers,
    );
  }
}
