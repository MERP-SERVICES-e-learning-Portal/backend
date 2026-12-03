import { Injectable, Logger } from '@nestjs/common';
import { OutboxStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QUEUE_NAMES, RedisService } from '../../common/redis/redis.service';

const EVENT_QUEUE_MAP: Record<string, string> = {
  'media.uploaded': QUEUE_NAMES.MEDIA,
  'course.completed': QUEUE_NAMES.CERTIFICATES,
  'assessment.failed': QUEUE_NAMES.AUTOMATION,
  'submission.ai_grade_requested': QUEUE_NAMES.AUTOMATION,
};

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Polls pending outbox events and dispatches them reliably to Redis BullMQ queues. */
  async dispatchPendingEvents(batchSize = 50): Promise<number> {
    const events = await this.prisma.outboxEvent.findMany({
      where: { status: OutboxStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });

    let dispatched = 0;
    for (const event of events) {
      const targetQueueName = EVENT_QUEUE_MAP[event.eventType] || QUEUE_NAMES.AUTOMATION;
      const queue = this.redis.queues[targetQueueName];

      try {
        await queue.add(event.eventType, event.payload as Record<string, unknown>, {
          jobId: event.id, // Idempotent job deduplication
        });
        await this.prisma.outboxEvent.update({
          where: { id: event.id },
          data: { status: OutboxStatus.PUBLISHED, publishedAt: new Date() },
        });
        dispatched += 1;
      } catch (err) {
        this.logger.error(`Failed to dispatch outbox event ${event.id}: ${String(err)}`);
        await this.prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            attempts: { increment: 1 },
            status: event.attempts >= 4 ? OutboxStatus.FAILED : OutboxStatus.PENDING,
          },
        });
      }
    }
    return dispatched;
  }
}
