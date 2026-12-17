import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsObject, IsString } from 'class-validator';
import { RateLimit, RateLimitGuard } from '../../common/guards/rate-limit.guard';
import { FormsService } from './forms.service';

class SubmitPublicFormDto {
  @IsString()
  submitterName!: string;

  @IsEmail()
  submitterEmail!: string;

  @IsObject()
  answers!: Record<string, unknown>;
}

@ApiTags('Public Event & Onboarding Forms')
@UseGuards(RateLimitGuard)
@Controller('forms/public')
export class PublicFormsController {
  constructor(private readonly forms: FormsService) {}

  @Get(':slug')
  getPublicForm(@Param('slug') slug: string) {
    return this.forms.getPublicForm(slug);
  }

  @RateLimit(10, 60)
  @Post(':slug/submit')
  submitPublicForm(@Param('slug') slug: string, @Body() dto: SubmitPublicFormDto) {
    return this.forms.submitPublicForm(slug, dto);
  }
}
