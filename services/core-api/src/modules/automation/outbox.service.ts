import { Injectable, Logger } from '@nestjs/common';
import { OutboxStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QUEUE_NAMES, RedisService } from '../../common/redis/redis.service';
import { WebhooksService } from '../platform-ops/webhooks.service';

const EVENT_QUEUE_MAP: Record<string, string> = {
  'media.uploaded': QUEUE_NAMES.MEDIA,
  'course.completed': QUEUE_NAMES.CERTIFICATES,
  'assessment.failed': QUEUE_NAMES.AUTOMATION,
  'submission.ai_grade_requested': QUEUE_NAMES.AUTOMATION,
  'governance.approval_requested': QUEUE_NAMES.AUTOMATION,
  'verification.email_otp_requested': QUEUE_NAMES.AUTOMATION,
};

interface RawOutboxRow {
  id: string;
  eventType: string;
  payload: Prisma.JsonValue;
  attempts: number;
}

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly webhooks: WebhooksService,
  ) {}

  /**
   * Multi-worker safe Outbox dispatcher using PostgreSQL FOR UPDATE SKIP LOCKED.
   * Atomically claims pending events, enqueues them to BullMQ, and broadcasts SSE Pub/Sub events.
   */
  async dispatchPendingEvents(batchSize = 50): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const events = await tx.$queryRaw<RawOutboxRow[]>`
        SELECT id, "eventType", payload, attempts
        FROM "OutboxEvent"
        WHERE status = 'PENDING'
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;

      let dispatched = 0;
      for (const event of events) {
        const targetQueueName = EVENT_QUEUE_MAP[event.eventType] || QUEUE_NAMES.AUTOMATION;
        const queue = this.redis.queues[targetQueueName];
        const payloadObj = (event.payload ?? {}) as Record<string, unknown>;

        try {
          await queue.add(event.eventType, payloadObj, { jobId: event.id });
          await tx.outboxEvent.update({
            where: { id: event.id },
            data: { status: OutboxStatus.PUBLISHED, publishedAt: new Date() },
          });

          if (typeof payloadObj.organizationId === 'string') {
            await this.redis.client.publish(
              `lms:events:org:${payloadObj.organizationId}`,
              JSON.stringify({ type: event.eventType, payload: payloadObj, at: new Date().toISOString() }),
            );
            this.webhooks
              .dispatchEvent(payloadObj.organizationId, event.eventType, payloadObj)
              .catch((err) => this.logger.warn(`Webhook fanout failed: ${String(err)}`));
          }

          dispatched += 1;
        } catch (err) {
          this.logger.error(`Failed to dispatch outbox event ${event.id}: ${String(err)}`);
          await tx.outboxEvent.update({
            where: { id: event.id },
            data: {
              attempts: { increment: 1 },
              status: event.attempts >= 4 ? OutboxStatus.FAILED : OutboxStatus.PENDING,
            },
          });
        }
      }
      return dispatched;
    });
  }
}
