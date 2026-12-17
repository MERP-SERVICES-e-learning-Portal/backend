import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BackupStatus, BackupTrigger } from '@prisma/client';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { S3StorageService } from '../../common/storage/s3-storage.service';

const execFileAsync = promisify(execFile);

@Injectable()
export class PlatformOpsService {
  private readonly logger = new Logger(PlatformOpsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly s3: S3StorageService,
  ) {}

  async getSystemTelemetry() {
    const [dbStats, vectorIndexRows, redisInfo, s3Healthy, lastBackup] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{ db_size_bytes: bigint; active_connections: bigint; max_connections: string }>
      >`
        SELECT
          pg_database_size(current_database()) AS db_size_bytes,
          (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS active_connections,
          current_setting('max_connections') AS max_connections
      `.catch(() => []),
      this.prisma.$queryRaw<Array<{ indexname: string }>>`
        SELECT indexname FROM pg_indexes WHERE indexname = 'idx_transcript_embedding'
      `.catch(() => []),
      this.redis.client.info('memory').catch(() => ''),
      this.s3.isHealthy(),
      this.prisma.systemBackupRecord.findFirst({
        where: { status: BackupStatus.COMPLETED },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    const usedMemMatch = redisInfo.match(/used_memory_human:([^\r\n]+)/);
    const dbRow = dbStats[0];

    return {
      postgres: {
        healthy: dbStats.length > 0,
        databaseSizeBytes: dbRow ? Number(dbRow.db_size_bytes) : 0,
        activeConnections: dbRow ? Number(dbRow.active_connections) : 0,
        maxConnections: dbRow ? Number(dbRow.max_connections) : 0,
        pgvectorHnswReady: vectorIndexRows.length > 0,
      },
      redis: {
        healthy: redisInfo.length > 0,
        usedMemoryHuman: usedMemMatch ? usedMemMatch[1].trim() : 'unknown',
      },
      s3: { healthy: s3Healthy },
      lastBackupAt: lastBackup?.completedAt ?? null,
    };
  }

  async runDatabaseBackup(trigger: BackupTrigger = BackupTrigger.MANUAL) {
    const lockKey = 'lock:platform:db-backup';
    const acquired = await this.redis.client.set(lockKey, '1', 'EX', 600, 'NX');
    if (!acquired) {
      throw new Error('A database backup is already in progress');
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const s3Key = `backups/postgres/lms_${timestamp}.dump`;
    const localPath = join(tmpdir(), `lms_${timestamp}.dump`);
    const record = await this.prisma.systemBackupRecord.create({
      data: { s3Key, trigger, status: BackupStatus.RUNNING },
    });

    try {
      const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
      if (!dbUrl) throw new Error('DATABASE_URL is not configured');

      await execFileAsync(
        'pg_dump',
        ['--format=custom', '--compress=9', '--file', localPath, dbUrl],
        { timeout: 300_000 },
      );

      const buf = await fs.readFile(localPath);
      const checksumSha256 = createHash('sha256').update(buf).digest('hex');
      await this.s3.uploadRawObject(s3Key, buf, 'application/octet-stream');

      const completed = await this.prisma.systemBackupRecord.update({
        where: { id: record.id },
        data: {
          status: BackupStatus.COMPLETED,
          sizeBytes: buf.length,
          checksumSha256,
          completedAt: new Date(),
        },
      });

      await this.pruneExpiredBackups(30);
      return completed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Database backup failed: ${msg}`);
      await this.prisma.systemBackupRecord.update({
        where: { id: record.id },
        data: { status: BackupStatus.FAILED, errorMessage: msg, completedAt: new Date() },
      });
      throw err;
    } finally {
      await fs.unlink(localPath).catch(() => undefined);
      await this.redis.client.del(lockKey).catch(() => undefined);
    }
  }

  private async pruneExpiredBackups(retentionDays: number): Promise<void> {
    const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
    const expired = await this.prisma.systemBackupRecord.findMany({
      where: { status: BackupStatus.COMPLETED, completedAt: { lt: cutoff } },
      take: 50,
    });
    for (const item of expired) {
      await this.s3.deleteRawObject(item.s3Key).catch(() => undefined);
      await this.prisma.systemBackupRecord.delete({ where: { id: item.id } }).catch(() => undefined);
    }
  }

  async listBackups(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.systemBackupRecord.findMany({
        orderBy: { startedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.systemBackupRecord.count(),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async getBackupDownloadUrl(backupId: string) {
    const backup = await this.prisma.systemBackupRecord.findUnique({ where: { id: backupId } });
    if (!backup || backup.status !== BackupStatus.COMPLETED) {
      throw new NotFoundException('Completed backup not found');
    }
    const url = await this.s3.createPresignedDownload(backup.s3Key, 60);
    return { url, expiresInSeconds: 60 };
  }
}
