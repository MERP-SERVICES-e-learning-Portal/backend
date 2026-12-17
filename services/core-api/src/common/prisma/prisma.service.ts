import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: [{ emit: 'event', level: 'query' }],
    });
    (this as unknown as { $on: (e: string, cb: (ev: { duration: number; query: string }) => void) => void }).$on(
      'query',
      (ev) => {
        if (ev.duration >= 250) {
          this.logger.warn(`Slow query (${ev.duration}ms): ${ev.query.slice(0, 180)}`);
        }
      },
    );
  }
  async onModuleInit(): Promise<void> {
    await this.$connect();
    await this.$executeRawUnsafe(
      'CREATE INDEX IF NOT EXISTS idx_transcript_embedding ON "TranscriptChunk" USING hnsw (embedding vector_cosine_ops)',
    ).catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Executes a callback inside a PostgreSQL transaction bound to app.current_org_id for RLS enforcement. */
  async withTenant<T>(
    organizationId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${organizationId}, true)`;
      return fn(tx);
    });
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
