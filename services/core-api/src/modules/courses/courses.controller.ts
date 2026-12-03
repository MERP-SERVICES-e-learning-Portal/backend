import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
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

@ApiTags('Courses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Get()
  listPublished(@Req() req: { user: AuthUser }) {
    return this.coursesService.listPublishedCourses(req.user.organizationId);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post()
  createCourse(@Req() req: { user: AuthUser }, @Body() dto: CreateCourseDto) {
    return this.coursesService.createCourse(req.user.organizationId, req.user.sub, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post(':courseId/modules')
  addModule(@Param('courseId') courseId: string, @Body() dto: CreateModuleDto) {
    return this.coursesService.addModule(courseId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('modules/:moduleId/lessons')
  addLesson(@Param('moduleId') moduleId: string, @Body() dto: CreateLessonDto) {
    return this.coursesService.addLesson(moduleId, dto);
  }

  @Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('lessons/:lessonId/media')
  registerMedia(@Param('lessonId') lessonId: string, @Body() dto: RegisterMediaDto) {
    return this.coursesService.registerMediaAsset(lessonId, dto.s3RawKey);
  }
}
