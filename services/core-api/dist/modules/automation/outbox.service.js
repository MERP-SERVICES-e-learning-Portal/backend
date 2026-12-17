"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var OutboxService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OutboxService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../../common/prisma/prisma.service");
const redis_service_1 = require("../../common/redis/redis.service");
const webhooks_service_1 = require("../platform-ops/webhooks.service");
const EVENT_QUEUE_MAP = {
    'media.uploaded': redis_service_1.QUEUE_NAMES.MEDIA,
    'course.completed': redis_service_1.QUEUE_NAMES.CERTIFICATES,
    'assessment.failed': redis_service_1.QUEUE_NAMES.AUTOMATION,
    'submission.ai_grade_requested': redis_service_1.QUEUE_NAMES.AUTOMATION,
    'governance.approval_requested': redis_service_1.QUEUE_NAMES.AUTOMATION,
    'verification.email_otp_requested': redis_service_1.QUEUE_NAMES.AUTOMATION,
};
let OutboxService = OutboxService_1 = class OutboxService {
    prisma;
    redis;
    webhooks;
    logger = new common_1.Logger(OutboxService_1.name);
    constructor(prisma, redis, webhooks) {
        this.prisma = prisma;
        this.redis = redis;
        this.webhooks = webhooks;
    }
    async dispatchPendingEvents(batchSize = 50) {
        return this.prisma.$transaction(async (tx) => {
            const events = await tx.$queryRaw `
        SELECT id, "eventType", payload, attempts
        FROM "OutboxEvent"
        WHERE status = 'PENDING'
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
            let dispatched = 0;
            for (const event of events) {
                const targetQueueName = EVENT_QUEUE_MAP[event.eventType] || redis_service_1.QUEUE_NAMES.AUTOMATION;
                const queue = this.redis.queues[targetQueueName];
                const payloadObj = (event.payload ?? {});
                try {
                    await queue.add(event.eventType, payloadObj, { jobId: event.id });
                    await tx.outboxEvent.update({
                        where: { id: event.id },
                        data: { status: client_1.OutboxStatus.PUBLISHED, publishedAt: new Date() },
                    });
                    if (typeof payloadObj.organizationId === 'string') {
                        await this.redis.client.publish(`lms:events:org:${payloadObj.organizationId}`, JSON.stringify({ type: event.eventType, payload: payloadObj, at: new Date().toISOString() }));
                        this.webhooks
                            .dispatchEvent(payloadObj.organizationId, event.eventType, payloadObj)
                            .catch((err) => this.logger.warn(`Webhook fanout failed: ${String(err)}`));
                    }
                    dispatched += 1;
                }
                catch (err) {
                    this.logger.error(`Failed to dispatch outbox event ${event.id}: ${String(err)}`);
                    await tx.outboxEvent.update({
                        where: { id: event.id },
                        data: {
                            attempts: { increment: 1 },
                            status: event.attempts >= 4 ? client_1.OutboxStatus.FAILED : client_1.OutboxStatus.PENDING,
                        },
                    });
                }
            }
            return dispatched;
        });
    }
};
exports.OutboxService = OutboxService;
exports.OutboxService = OutboxService = OutboxService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        redis_service_1.RedisService,
        webhooks_service_1.WebhooksService])
], OutboxService);
//# sourceMappingURL=outbox.service.js.map