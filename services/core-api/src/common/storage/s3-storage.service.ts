import { CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ScanStatus, StorageZone } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

const ZONE_PREFIX: Record<StorageZone, string> = {
  [StorageZone.KYC_PRIVATE]: 'kyc-private',
  [StorageZone.RAW_MEDIA]: 'raw-media',
  [StorageZone.HLS_PROTECTED]: 'hls-protected',
  [StorageZone.CERTIFICATES]: 'certificates',
  [StorageZone.DOCUMENTS]: 'documents',
};

@Injectable()
export class S3StorageService implements OnModuleInit {
  private readonly logger = new Logger(S3StorageService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(private readonly prisma: PrismaService) {
    this.bucket = process.env.S3_BUCKET || 'lms-media';
    this.s3 = new S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT), // Required for MinIO / S3-compatible stores
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
        secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin_secret',
      },
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Created S3 bucket: ${this.bucket}`);
      } catch (err) {
        this.logger.warn(`Could not ensure S3 bucket ${this.bucket}: ${String(err)}`);
      }
    }
  }

  /** Creates a presigned PUT URL and records the object in the relational StorageObject table. */
  async createPresignedUpload(input: {
    organizationId: string;
    ownerUserId: string;
    zone: StorageZone;
    filename: string;
    mimeType: string;
    sizeBytes?: number;
  }) {
    const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `${ZONE_PREFIX[input.zone]}/${input.organizationId}/${input.ownerUserId}/${randomUUID()}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: input.mimeType,
    });
    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 900 });

    const record = await this.prisma.storageObject.create({
      data: {
        organizationId: input.organizationId,
        ownerUserId: input.ownerUserId,
        zone: input.zone,
        bucket: this.bucket,
        objectKey,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.sizeBytes ?? 0),
        scanStatus: ScanStatus.PENDING_SCAN,
      },
    });

    return {
      storageObjectId: record.id,
      zone: input.zone,
      bucket: this.bucket,
      objectKey,
      uploadUrl,
      expiresInSeconds: 900,
    };
  }

  /** Issues a short-lived presigned GET URL for private S3 objects (KYC docs, HLS, certificates). */
  async createPresignedDownload(objectKey: string, expiresInSeconds = 120): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });
    return getSignedUrl(this.s3, command, { expiresIn: expiresInSeconds });
  }

  async uploadRawObject(objectKey: string, body: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async deleteRawObject(objectKey: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }));
  }

  async getObjectBuffer(objectKey: string): Promise<Buffer> {
    const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: objectKey }));
    if (!res.Body) throw new Error(`Empty S3 body for ${objectKey}`);
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return true;
    } catch {
      return false;
    }
  }

  /** Uploads a server-generated buffer (e.g., PDF certificate) to S3 and tracks it in StorageObject. */
  async uploadBuffer(input: {
    organizationId: string;
    ownerUserId: string;
    zone: StorageZone;
    objectKey: string;
    buffer: Buffer;
    mimeType: string;
  }) {
    const sha256Checksum = createHash('sha256').update(input.buffer).digest('hex');
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: input.objectKey,
        Body: input.buffer,
        ContentType: input.mimeType,
      }),
    );

    return this.prisma.storageObject.upsert({
      where: { objectKey: input.objectKey },
      update: { sizeBytes: BigInt(input.buffer.length), sha256Checksum, scanStatus: ScanStatus.CLEAN },
      create: {
        organizationId: input.organizationId,
        ownerUserId: input.ownerUserId,
        zone: input.zone,
        bucket: this.bucket,
        objectKey: input.objectKey,
        mimeType: input.mimeType,
        sizeBytes: BigInt(input.buffer.length),
        sha256Checksum,
        scanStatus: ScanStatus.CLEAN,
      },
    });
  }
}
