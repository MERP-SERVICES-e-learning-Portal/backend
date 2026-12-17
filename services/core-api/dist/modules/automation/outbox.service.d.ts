import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { WebhooksService } from '../platform-ops/webhooks.service';
export declare class OutboxService {
    private readonly prisma;
    private readonly redis;
    private readonly webhooks;
    private readonly logger;
    constructor(prisma: PrismaService, redis: RedisService, webhooks: WebhooksService);
    dispatchPendingEvents(batchSize?: number): Promise<number>;
}
