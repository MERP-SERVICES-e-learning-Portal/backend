"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const bullmq_1 = require("bullmq");
const app_module_1 = require("./app.module");
const redis_service_1 = require("./common/redis/redis.service");
const outbox_service_1 = require("./modules/automation/outbox.service");
const certificates_service_1 = require("./modules/certificates/certificates.service");
const logger = new common_1.Logger('LMSWorker');
async function startWorkers() {
    const app = await core_1.NestFactory.createApplicationContext(app_module_1.AppModule);
    const outboxService = app.get(outbox_service_1.OutboxService);
    const certificatesService = app.get(certificates_service_1.CertificatesService);
    const redisService = app.get(redis_service_1.RedisService);
    const connection = {
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || undefined,
    };
    setInterval(() => {
        outboxService.dispatchPendingEvents().catch((err) => {
            logger.error(`Outbox poll error: ${String(err)}`);
        });
    }, 2000);
    const certWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.CERTIFICATES, async (job) => {
        logger.log(`Issuing certificate for enrollment=${job.data.enrollmentId}`);
        await certificatesService.issueForEnrollment(job.data.enrollmentId);
    }, { connection, concurrency: 5 });
    const automationWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.AUTOMATION, async (job) => {
        logger.log(`Processing automation event=${job.name} job=${job.id}`);
    }, { connection, concurrency: 10 });
    for (const w of [certWorker, automationWorker]) {
        w.on('failed', async (job, err) => {
            if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
                await redisService.queues[redis_service_1.QUEUE_NAMES.DEAD_LETTER].add('dlq', {
                    sourceQueue: w.name,
                    jobName: job.name,
                    data: job.data,
                    error: err.message,
                });
            }
        });
    }
    logger.log('LMS Background Workers & Outbox Poller started');
}
startWorkers();
//# sourceMappingURL=worker.js.map