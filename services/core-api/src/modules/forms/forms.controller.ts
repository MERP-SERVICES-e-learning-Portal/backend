import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FormSubmissionStatus, FormType, Role } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { type FormFieldDef, FormsService } from './forms.service';

class CreateFormDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsEnum(FormType)
  type?: FormType;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  fields!: FormFieldDef[];

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsString()
  eventDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;
}

class TogglePublishDto {
  @IsBoolean()
  isPublished!: boolean;
}

class DecideSubmissionDto {
  @IsEnum(FormSubmissionStatus)
  status!: FormSubmissionStatus;
}

@ApiTags('Event & Onboarding Form Builder')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('admin/forms')
export class FormsController {
  constructor(private readonly forms: FormsService) {}

  @Get()
  listForms(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.forms.listForms(req.user.organizationId, query.page, query.limit);
  }

  @Post()
  createForm(@Req() req: { user: AuthUser }, @Body() dto: CreateFormDto) {
    return this.forms.createForm(req.user.organizationId, dto);
  }

  @Patch(':formId/publish')
  togglePublish(
    @Req() req: { user: AuthUser },
    @Param('formId') formId: string,
    @Body() dto: TogglePublishDto,
  ) {
    return this.forms.togglePublish(req.user.organizationId, formId, dto.isPublished);
  }

  @Delete(':formId')
  deleteForm(@Req() req: { user: AuthUser }, @Param('formId') formId: string) {
    return this.forms.deleteForm(req.user.organizationId, formId);
  }

  @Get(':formId/submissions')
  listSubmissions(
    @Req() req: { user: AuthUser },
    @Param('formId') formId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.forms.listSubmissions(req.user.organizationId, formId, query.page, query.limit);
  }

  @Patch('submissions/:submissionId')
  decideSubmission(
    @Req() req: { user: AuthUser },
    @Param('submissionId') submissionId: string,
    @Body() dto: DecideSubmissionDto,
  ) {
    return this.forms.decideSubmission(req.user.organizationId, submissionId, dto.status);
  }
}
