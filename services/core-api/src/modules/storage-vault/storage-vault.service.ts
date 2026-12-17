import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ScanStatus, StorageZone } from '@prisma/client';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

@Injectable()
export class StorageVaultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
  ) {}

  async listDocuments(
    organizationId: string,
    page = 1,
    limit = 20,
    folderPath?: string,
    q?: string,
  ) {
    const skip = (page - 1) * limit;
    const where: Prisma.StorageObjectWhereInput = {
      organizationId,
      zone: StorageZone.DOCUMENTS,
      ...(folderPath?.trim() ? { folderPath: folderPath.trim() } : {}),
      ...(q?.trim()
        ? {
            OR: [
              { displayName: { contains: q.trim(), mode: 'insensitive' } },
              { objectKey: { contains: q.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, agg] = await Promise.all([
      this.prisma.storageObject.findMany({
        where,
        include: { owner: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.storageObject.count({ where }),
      this.prisma.storageObject.aggregate({
        where: { organizationId, zone: StorageZone.DOCUMENTS },
        _sum: { sizeBytes: true },
      }),
    ]);

    const serialized = items.map((item) => ({
      ...item,
      sizeBytes: Number(item.sizeBytes),
    }));

    return {
      ...buildPaginatedResult(serialized, total, page, limit),
      totalBytesUsed: Number(agg._sum.sizeBytes ?? 0),
    };
  }

  async presignUpload(input: {
    organizationId: string;
    ownerUserId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    folderPath?: string;
  }) {
    const presigned = await this.s3.createPresignedUpload({
      organizationId: input.organizationId,
      ownerUserId: input.ownerUserId,
      zone: StorageZone.DOCUMENTS,
      filename: input.filename,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
    });

    await this.prisma.storageObject.update({
      where: { id: presigned.storageObjectId },
      data: {
        displayName: input.filename,
        folderPath: input.folderPath?.trim() || '/',
      },
    });

    return presigned;
  }

  async confirmUpload(organizationId: string, storageObjectId: string, sizeBytes?: number) {
    const existing = await this.prisma.storageObject.findFirst({
      where: { id: storageObjectId, organizationId, zone: StorageZone.DOCUMENTS },
    });
    if (!existing) throw new NotFoundException('Document not found');

    const updated = await this.prisma.storageObject.update({
      where: { id: storageObjectId },
      data: {
        scanStatus: ScanStatus.CLEAN,
        ...(typeof sizeBytes === 'number' ? { sizeBytes: BigInt(sizeBytes) } : {}),
      },
    });
    return { ...updated, sizeBytes: Number(updated.sizeBytes) };
  }

  async getDownloadUrl(organizationId: string, storageObjectId: string) {
    const doc = await this.prisma.storageObject.findFirst({
      where: { id: storageObjectId, organizationId, zone: StorageZone.DOCUMENTS },
    });
    if (!doc) throw new NotFoundException('Document not found');
    const url = await this.s3.createPresignedDownload(doc.objectKey, 120);
    return { url, expiresInSeconds: 120 };
  }

  async deleteDocument(organizationId: string, storageObjectId: string) {
    const doc = await this.prisma.storageObject.findFirst({
      where: { id: storageObjectId, organizationId, zone: StorageZone.DOCUMENTS },
    });
    if (!doc) throw new NotFoundException('Document not found');
    await this.s3.deleteRawObject(doc.objectKey).catch(() => undefined);
    await this.prisma.storageObject.delete({ where: { id: storageObjectId } });
    return { deleted: true };
  }
}
