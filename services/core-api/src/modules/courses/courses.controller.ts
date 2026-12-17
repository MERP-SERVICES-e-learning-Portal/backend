import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CourseStatus, Role } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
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
    return this.coursesService.updateCourseStatus(req.user.organizationId, courseId, dto.status);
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
  @Post('modules/:moduleId/lessons')
  addLesson(
    @Req() req: { user: AuthUser },
    @Param('moduleId') moduleId: string,
    @Body() dto: CreateLessonDto,
  ) {
    return this.coursesService.addLesson(req.user.organizationId, moduleId, dto);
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
}
