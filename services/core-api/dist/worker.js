"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const bullmq_1 = require("bullmq");
const app_module_1 = require("./app.module");
const mail_service_1 = require("./common/mail/mail.service");
const redis_service_1 = require("./common/redis/redis.service");
const automation_service_1 = require("./modules/automation/automation.service");
const outbox_service_1 = require("./modules/automation/outbox.service");
const certificates_service_1 = require("./modules/certificates/certificates.service");
const marketing_service_1 = require("./modules/marketing/marketing.service");
const platform_ops_service_1 = require("./modules/platform-ops/platform-ops.service");
const webhooks_service_1 = require("./modules/platform-ops/webhooks.service");
const logger = new common_1.Logger('LMSWorker');
async function startWorkers() {
    const app = await core_1.NestFactory.createApplicationContext(app_module_1.AppModule);
    const outboxService = app.get(outbox_service_1.OutboxService);
    const automationService = app.get(automation_service_1.AutomationService);
    const certificatesService = app.get(certificates_service_1.CertificatesService);
    const mailService = app.get(mail_service_1.MailService);
    const redisService = app.get(redis_service_1.RedisService);
    const platformOpsService = app.get(platform_ops_service_1.PlatformOpsService);
    const webhooksService = app.get(webhooks_service_1.WebhooksService);
    const marketingService = app.get(marketing_service_1.MarketingService);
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
    setInterval(() => {
        automationService.runScheduledAutomations().catch((err) => {
            logger.error(`Scheduled automation error: ${String(err)}`);
        });
        marketingService.dispatchDueScheduledCampaigns().catch((err) => {
            logger.error(`Scheduled campaign dispatch error: ${String(err)}`);
        });
    }, 60000);
    setInterval(() => {
        platformOpsService
            .getSystemTelemetry()
            .then((t) => {
            const last = t.lastBackupAt ? new Date(t.lastBackupAt).getTime() : 0;
            if (Date.now() - last >= 20 * 3600_000) {
                return platformOpsService.runDatabaseBackup('SCHEDULED');
            }
            return undefined;
        })
            .catch((err) => logger.warn(`Scheduled backup check skipped: ${String(err)}`));
    }, 6 * 3600_000);
    const mediaWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.MEDIA, async (job) => {
        if (job.data.mediaAssetId) {
            logger.log(`Processing media upload=${job.data.mediaAssetId}`);
            await automationService.processMediaUpload(job.data.mediaAssetId);
        }
    }, { connection, concurrency: 4 });
    const certWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.CERTIFICATES, async (job) => {
        logger.log(`Issuing certificate for enrollment=${job.data.enrollmentId}`);
        await certificatesService.issueForEnrollment(job.data.enrollmentId);
        if (job.data.courseId) {
            await automationService.evaluateCourseRules(job.data.courseId, 'course.completed', job.data);
        }
    }, { connection, concurrency: 5 });
    const mailWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.MAIL, async (job) => {
        await mailService.deliverQueuedEmail(job.data);
    }, { connection, concurrency: 10 });
    const automationWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.AUTOMATION, async (job) => {
        logger.log(`Processing automation event=${job.name} job=${job.id}`);
        if (job.name === 'submission.ai_grade_requested' && typeof job.data.submissionId === 'string') {
            await automationService.gradeSubmissionWithAi(job.data.submissionId);
        }
        else if (job.name === 'enrollment.milestone_reached' &&
            typeof job.data.enrollmentId === 'string' &&
            typeof job.data.milestonePct === 'number') {
            await automationService.sendMilestoneEncouragement(job.data.enrollmentId, job.data.milestonePct);
        }
        else if (job.name === 'marketing.campaign_dispatch' &&
            typeof job.data.organizationId === 'string' &&
            typeof job.data.campaignId === 'string') {
            await marketingService.executeCampaignDispatch(job.data.organizationId, job.data.campaignId);
        }
        else if (typeof job.data.courseId === 'string') {
            await automationService.evaluateCourseRules(job.data.courseId, job.name, job.data);
        }
    }, { connection, concurrency: 10 });
    const webhookWorker = new bullmq_1.Worker(redis_service_1.QUEUE_NAMES.WEBHOOKS, async (job) => {
        await webhooksService.deliverWebhookJob(job.data.deliveryId);
    }, { connection, concurrency: 10 });
    const workers = [mediaWorker, certWorker, mailWorker, automationWorker, webhookWorker];
    for (const w of workers) {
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
    const shutdown = async (signal) => {
        logger.log(`Received ${signal}; draining BullMQ workers...`);
        await Promise.all(workers.map((w) => w.close()));
        await app.close();
        process.exit(0);
    };
    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('SIGINT', () => void shutdown('SIGINT'));
    logger.log('LMS Background Workers & Outbox Poller started');
}
startWorkers();
//# sourceMappingURL=worker.js.map