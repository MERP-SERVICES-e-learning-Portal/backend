import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { StorageVaultService } from './storage-vault.service';

class ListStorageQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  folder?: string;
}

class PresignDocumentDto {
  @IsString()
  filename!: string;

  @IsString()
  mimeType!: string;

  @IsInt()
  @Min(0)
  sizeBytes!: number;

  @IsOptional()
  @IsString()
  folderPath?: string;
}

class ConfirmDocumentDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  sizeBytes?: number;
}

@ApiTags('Document Storage Vault')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INSTRUCTOR, Role.ORG_ADMIN, Role.SUPER_ADMIN)
@Controller('admin/storage')
export class StorageVaultController {
  constructor(private readonly storageVault: StorageVaultService) {}

  @Get()
  listDocuments(@Req() req: { user: AuthUser }, @Query() query: ListStorageQueryDto) {
    return this.storageVault.listDocuments(
      req.user.organizationId,
      query.page,
      query.limit,
      query.folder,
      query.q,
    );
  }

  @Post('presign')
  presignUpload(@Req() req: { user: AuthUser }, @Body() dto: PresignDocumentDto) {
    return this.storageVault.presignUpload({
      organizationId: req.user.organizationId,
      ownerUserId: req.user.sub,
      ...dto,
    });
  }

  @Post(':id/confirm')
  confirmUpload(
    @Req() req: { user: AuthUser },
    @Param('id') id: string,
    @Body() dto: ConfirmDocumentDto,
  ) {
    return this.storageVault.confirmUpload(req.user.organizationId, id, dto.sizeBytes);
  }

  @Get(':id/download')
  getDownload(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.storageVault.getDownloadUrl(req.user.organizationId, id);
  }

  @Delete(':id')
  deleteDocument(@Req() req: { user: AuthUser }, @Param('id') id: string) {
    return this.storageVault.deleteDocument(req.user.organizationId, id);
  }
}
