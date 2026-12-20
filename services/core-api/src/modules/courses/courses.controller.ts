import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CourseStatus, Role } from '@prisma/client';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { IdentityProvisioningService } from '../auth/identity-provisioning.service';
import { CoursesService } from './courses.service';

class CreateCourseDto {
  @IsString()
  title!: string;

  @IsString()
  slug!: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  passingScore?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  category?: string;
}

class UpdateCourseDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  passingScore?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  version?: number;
}

class CreateModuleDto {
  @IsString()
  title!: string;

  @IsInt()
  @Min(1)
  sortOrder!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  unlockAfter?: number;
}

class CreateLessonDto {
  @IsString()
  title!: string;

  @IsInt()
  @Min(1)
  sortOrder!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;

  @IsOptional()
  @IsBoolean()
  isPreview?: boolean;
}

class AskTutorDto {
  @IsString()
  question!: string;
}

class RegisterMediaDto {
  @IsString()
  s3RawKey!: string;
}

class UpdateCourseStatusDto {
  @IsEnum(CourseStatus)
  status!: CourseStatus;
}

class PresignUploadDto {
  @IsString()
  filename!: string;

  @IsString()
  contentType!: string;
}

class ReorderModulesDto {
  @IsArray()
  @IsString({ each: true })
  moduleIds!: string[];
}

class ReorderLessonsDto {
  @IsArray()
  @IsString({ each: true })
  lessonIds!: string[];
}

class UpdateModuleDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sortOrder?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  unlockAfter?: number;
}

class UpdateLessonDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sortOrder?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;

  @IsOptional()
  @IsBoolean()
  isPreview?: boolean;
}

@ApiTags('Courses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get()
  listPublished(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.coursesService.listPublishedCourses(
      req.user.organizationId,
      query.page,
      query.limit,
    );
  }

  @Get('search')
  search(@Req() req: { user: AuthUser }, @Query('q') q = '') {
    return this.coursesService.searchCourses(req.user.organizationId, q);
  }

  @Get(':courseId')
  getById(@Req() req: { user: AuthUser }, @Param('courseId') courseId: string) {
    return this.coursesService.getCourseById(req.user.organizationId, courseId);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post()
  createCourse(@Req() req: { user: AuthUser }, @Body() dto: CreateCourseDto) {
    return this.coursesService.createCourse(req.user.organizationId, req.user.sub, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch(':courseId')
  updateCourse(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.coursesService.updateCourse(req.user.organizationId, courseId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch(':courseId/status')
  updateStatus(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: UpdateCourseStatusDto,
  ) {
    return this.coursesService.updateCourseStatus(
      req.user.organizationId,
      courseId,
      dto.status,
      req.user.role,
    );
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post(':courseId/modules')
  addModule(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: CreateModuleDto,
  ) {
    return this.coursesService.addModule(req.user.organizationId, courseId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch(':courseId/modules/reorder')
  reorderModules(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: ReorderModulesDto,
  ) {
    return this.coursesService.reorderModules(req.user.organizationId, courseId, dto.moduleIds);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch('modules/:moduleId')
  updateModule(
    @Req() req: { user: AuthUser },
    @Param('moduleId') moduleId: string,
    @Body() dto: UpdateModuleDto,
  ) {
    return this.coursesService.updateModule(req.user.organizationId, moduleId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Delete('modules/:moduleId')
  deleteModule(@Req() req: { user: AuthUser }, @Param('moduleId') moduleId: string) {
    return this.coursesService.deleteModule(req.user.organizationId, moduleId);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch('modules/:moduleId/lessons/reorder')
  reorderLessons(
    @Req() req: { user: AuthUser },
    @Param('moduleId') moduleId: string,
    @Body() dto: ReorderLessonsDto,
  ) {
    return this.coursesService.reorderLessons(req.user.organizationId, moduleId, dto.lessonIds);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('modules/:moduleId/lessons')
  addLesson(
    @Req() req: { user: AuthUser },
    @Param('moduleId') moduleId: string,
    @Body() dto: CreateLessonDto,
  ) {
    return this.coursesService.addLesson(req.user.organizationId, moduleId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Patch('lessons/:lessonId')
  updateLesson(
    @Req() req: { user: AuthUser },
    @Param('lessonId') lessonId: string,
    @Body() dto: UpdateLessonDto,
  ) {
    return this.coursesService.updateLesson(req.user.organizationId, lessonId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Delete('lessons/:lessonId')
  deleteLesson(@Req() req: { user: AuthUser }, @Param('lessonId') lessonId: string) {
    return this.coursesService.deleteLesson(req.user.organizationId, lessonId);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('lessons/:lessonId/media/presign')
  presignUpload(
    @Req() req: { user: AuthUser },
    @Param('lessonId') lessonId: string,
    @Body() dto: PresignUploadDto,
  ) {
    return this.coursesService.createPresignedUpload(
      req.user.organizationId,
      req.user.sub,
      lessonId,
      dto.filename,
      dto.contentType,
    );
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('lessons/:lessonId/media')
  registerMedia(
    @Req() req: { user: AuthUser },
    @Param('lessonId') lessonId: string,
    @Body() dto: RegisterMediaDto,
  ) {
    return this.coursesService.registerMediaAsset(req.user.organizationId, lessonId, dto.s3RawKey);
  }

  @Get('lessons/:lessonId/playback')
  playback(@Req() req: { user: AuthUser }, @Param('lessonId') lessonId: string) {
    return this.coursesService.getLessonPlayback(
      req.user.organizationId,
      req.user.sub,
      req.user.role,
      lessonId,
    );
  }

  @Post(':courseId/tutor/ask')
  askTutor(
    @Req() req: { user: AuthUser },
    @Param('courseId') courseId: string,
    @Body() dto: AskTutorDto,
  ) {
    return this.coursesService.askLessonTutor(
      req.user.organizationId,
      req.user.sub,
      courseId,
      dto.question,
    );
  }
}

class OnboardStudentDto {
  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsEmail()
  email!: string;
}

@ApiTags('Public Course Catalog')
@Controller('public/courses')
export class PublicCoursesController {
  constructor(
    private readonly coursesService: CoursesService,
    private readonly identityProvisioning: IdentityProvisioningService,
  ) {}

  @Post(':courseId/onboard')
  async onboardStudent(
    @Param('courseId') courseId: string,
    @Body() dto: OnboardStudentDto,
    @Query('org') org?: string,
  ) {
    const orgId = await this.coursesService.resolvePublicOrganizationId(org);
    return this.identityProvisioning.provisionStudentForCourse({
      organizationId: orgId,
      firstName: dto.firstName,
      lastName: dto.lastName,
      personalEmail: dto.email,
      courseId,
    });
  }

  @Get()
  async listPublic(
    @Query() query: PaginationQueryDto,
    @Query('org') org?: string,
  ) {
    const orgId = await this.coursesService.resolvePublicOrganizationId(org);
    return this.coursesService.listPublicCatalog(orgId, query.page, query.limit);
  }

  @Get('search')
  async searchPublic(@Query('q') q = '', @Query('org') org?: string) {
    const orgId = await this.coursesService.resolvePublicOrganizationId(org);
    return this.coursesService.searchCourses(orgId, q);
  }

  @Get(':idOrSlug')
  async getPublic(@Param('idOrSlug') idOrSlug: string, @Query('org') org?: string) {
    const orgId = await this.coursesService.resolvePublicOrganizationId(org);
    return this.coursesService.getPublicCourseByIdOrSlug(orgId, idOrSlug);
  }
}
