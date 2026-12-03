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
const EVENT_QUEUE_MAP = {
    'media.uploaded': redis_service_1.QUEUE_NAMES.MEDIA,
    'course.completed': redis_service_1.QUEUE_NAMES.CERTIFICATES,
    'assessment.failed': redis_service_1.QUEUE_NAMES.AUTOMATION,
    'submission.ai_grade_requested': redis_service_1.QUEUE_NAMES.AUTOMATION,
};
let OutboxService = OutboxService_1 = class OutboxService {
    prisma;
    redis;
    logger = new common_1.Logger(OutboxService_1.name);
    constructor(prisma, redis) {
        this.prisma = prisma;
        this.redis = redis;
    }
    async dispatchPendingEvents(batchSize = 50) {
        const events = await this.prisma.outboxEvent.findMany({
            where: { status: client_1.OutboxStatus.PENDING },
            orderBy: { createdAt: 'asc' },
            take: batchSize,
        });
        let dispatched = 0;
        for (const event of events) {
            const targetQueueName = EVENT_QUEUE_MAP[event.eventType] || redis_service_1.QUEUE_NAMES.AUTOMATION;
            const queue = this.redis.queues[targetQueueName];
            try {
                await queue.add(event.eventType, event.payload, {
                    jobId: event.id,
                });
                await this.prisma.outboxEvent.update({
                    where: { id: event.id },
                    data: { status: client_1.OutboxStatus.PUBLISHED, publishedAt: new Date() },
                });
                dispatched += 1;
            }
            catch (err) {
                this.logger.error(`Failed to dispatch outbox event ${event.id}: ${String(err)}`);
                await this.prisma.outboxEvent.update({
                    where: { id: event.id },
                    data: {
                        attempts: { increment: 1 },
                        status: event.attempts >= 4 ? client_1.OutboxStatus.FAILED : client_1.OutboxStatus.PENDING,
                    },
                });
            }
        }
        return dispatched;
    }
};
exports.OutboxService = OutboxService;
exports.OutboxService = OutboxService = OutboxService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        redis_service_1.RedisService])
], OutboxService);
//# sourceMappingURL=outbox.service.js.map