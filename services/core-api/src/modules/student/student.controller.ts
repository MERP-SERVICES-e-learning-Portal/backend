import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, VerificationStatus } from '@prisma/client';
import { IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, Min } from 'class-validator';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StudentLmsService } from './student-lms.service';

class LessonProgressDto {
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  lastTimestampSec?: number;
}

class CreateLessonNoteDto {
  @IsInt()
  @Min(0)
  timestampSec!: number;

  @IsString()
  content!: string;
}

class SubmitStudentAssessmentDto {
  @IsObject()
  answers!: Record<string, string>;
}

class SandboxRunDto {
  @IsString()
  language!: string;

  @IsObject()
  files!: Record<string, string>;
}

class SandboxSubmitDto {
  @IsString()
  language!: string;

  @IsObject()
  files!: Record<string, string>;

  @IsObject()
  telemetry!: {
    pasteEventsCount: number;
    totalPastedChars: number;
    keystrokeCount: number;
    activeSeconds: number;
    snapshotCount: number;
  };
}

class SandboxHintDto {
  @IsObject()
  files!: Record<string, string>;

  @IsString()
  question!: string;
}

class SendMessageDto {
  @IsString()
  body!: string;
}

class AiChatDto {
  @IsArray()
  messages!: Array<{ role: 'user' | 'assistant'; content: string }>;

  @IsOptional()
  @IsString()
  courseId?: string;
}

class SkillDiagnosticDto {
  @IsArray()
  results!: Array<{ skillSlug: string; skillLabel: string; scorePct: number }>;
}

class CreatePortfolioItemDto {
  @IsString()
  title!: string;

  @IsString()
  summary!: string;

  @IsOptional()
  @IsString()
  courseId?: string;

  @IsOptional()
  @IsString()
  artifactUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

@ApiTags('Student LMS & Portfolio')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, RateLimitGuard)
@Roles(Role.STUDENT, Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('student')
export class StudentController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentLms: StudentLmsService,
  ) {}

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

  @Get('enrollments')
  getEnrollments(@Req() req: { user: AuthUser }) {
    return this.studentLms.getEnrollments(req.user.sub);
  }

  @Get('courses/:courseId')
  getCourseDetail(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.studentLms.getCourseDetail(req.user.organizationId, req.user.sub, courseId);
  }

  @Patch('courses/:courseId/lessons/:lessonId/progress')
  updateLessonProgress(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Param('lessonId') lessonId: string,
    @Body() dto: LessonProgressDto,
  ) {
    return this.studentLms.updateLessonProgress(req.user.sub, courseId, lessonId, dto);
  }

  @Get('lessons/:lessonId/notes')
  getLessonNotes(@Req() req: { user: AuthUser }, @Param('lessonId') lessonId: string) {
    return this.studentLms.getLessonNotes(req.user.sub, lessonId);
  }

  @Post('lessons/:lessonId/notes')
  createLessonNote(
    @Req() req: { user: AuthUser },
    @Param('lessonId') lessonId: string,
    @Body() dto: CreateLessonNoteDto,
  ) {
    return this.studentLms.createLessonNote(req.user.sub, lessonId, dto);
  }

  @Get('assessments')
  listAssessments(@Req() req: { user: AuthUser }) {
    return this.studentLms.listAssessments(req.user.organizationId, req.user.sub);
  }

  @Get('assessments/:id')
  getAssessment(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.studentLms.getAssessment(req.user.organizationId, id);
  }

  @RateLimit(10, 60)
  @Post('assessments/:id/submit')
  submitAssessment(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Body() dto: SubmitStudentAssessmentDto,
  ) {
    return this.studentLms.submitAssessment(req.user.sub, id, dto.answers);
  }

  @RateLimit(20, 60)
  @Post('assignments/:assignmentId/run')
  runAssignment(@Param('assignmentId') assignmentId: string, @Body() dto: SandboxRunDto) {
    return this.studentLms.runAssignment(assignmentId, dto);
  }

  @RateLimit(10, 60)
  @Post('assignments/:assignmentId/submit')
  submitAssignment(
    @Req() req: { user: AuthUser },
    @Param('assignmentId') assignmentId: string,
    @Body() dto: SandboxSubmitDto,
  ) {
    return this.studentLms.submitAssignment(req.user.organizationId, req.user.sub, assignmentId, dto);
  }

  @RateLimit(15, 60)
  @Post('assignments/:assignmentId/hint')
  askAssignmentHint(@Param('assignmentId') assignmentId: string, @Body() dto: SandboxHintDto) {
    return this.studentLms.askAssignmentHint(assignmentId, dto);
  }

  @Get('certificates')
  listCertificates(@Req() req: { user: AuthUser }) {
    return this.studentLms.listCertificates(req.user.sub);
  }

  @Get('communications/:channelType/:channelId')
  getMessages(
    @Req() req: { user: AuthUser },
    @Param('channelType') channelType: string,
    @Param('channelId') channelId: string,
  ) {
    return this.studentLms.getMessages(req.user.organizationId, channelType, channelId);
  }

  @RateLimit(30, 60)
  @Post('communications/:channelType/:channelId')
  sendMessage(
    @Req() req: { user: AuthUser },
    @Param('channelType') channelType: string,
    @Param('channelId') channelId: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.studentLms.sendMessage(
      req.user.organizationId,
      req.user.sub,
      req.user.role,
      channelType,
      channelId,
      dto.body,
    );
  }

  @RateLimit(20, 60)
  @Post('ai/chat')
  aiChat(@Req() req: { user: AuthUser }, @Body() dto: AiChatDto) {
    return this.studentLms.aiChat(
      req.user.organizationId,
      req.user.sub,
      dto.messages,
      dto.courseId,
    );
  }

  @Get('skills')
  getSkills(@Req() req: { user: AuthUser }) {
    return this.studentLms.getSkillMastery(req.user.sub);
  }

  @Post('skills/diagnostic')
  saveDiagnostic(@Req() req: { user: AuthUser }, @Body() dto: SkillDiagnosticDto) {
    return this.studentLms.saveSkillDiagnostic(req.user.sub, dto.results);
  }

  @Get('portfolio')
  getMyPortfolio(@Req() req: { user: AuthUser }) {
    return this.studentLms.getMyPortfolio(req.user.sub);
  }

  @Post('portfolio')
  createPortfolioItem(@Req() req: { user: AuthUser }, @Body() dto: CreatePortfolioItemDto) {
    return this.studentLms.createPortfolioItem(req.user.sub, dto);
  }
}

@ApiTags('Public Graduate Portfolios')
@Controller('public/portfolio')
export class PublicPortfolioController {
  constructor(private readonly studentLms: StudentLmsService) {}

  @Get(':username')
  getPublic(@Param('username') username: string) {
    return this.studentLms.getPublicPortfolio(username);
  }
}
