import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Job, Worker } from 'bullmq';
import { AppModule } from './app.module';
import { MailService, type MailJobPayload } from './common/mail/mail.service';
import { QUEUE_NAMES, RedisService } from './common/redis/redis.service';
import { AutomationService } from './modules/automation/automation.service';
import { OutboxService } from './modules/automation/outbox.service';
import { CertificatesService } from './modules/certificates/certificates.service';
import { MarketingService } from './modules/marketing/marketing.service';
import { PlatformOpsService } from './modules/platform-ops/platform-ops.service';
import { WebhooksService } from './modules/platform-ops/webhooks.service';

const logger = new Logger('LMSWorker');

async function startWorkers() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const outboxService = app.get(OutboxService);
  const automationService = app.get(AutomationService);
  const certificatesService = app.get(CertificatesService);
  const mailService = app.get(MailService);
  const redisService = app.get(RedisService);
  const platformOpsService = app.get(PlatformOpsService);
  const webhooksService = app.get(WebhooksService);
  const marketingService = app.get(MarketingService);

  const connection = {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined,
  };

  // 1. Outbox Poller Loop (multi-worker safe via FOR UPDATE SKIP LOCKED)
  setInterval(() => {
    outboxService.dispatchPendingEvents().catch((err) => {
      logger.error(`Outbox poll error: ${String(err)}`);
    });
  }, 2000);

  // 1b. Scheduled Cron Automations & Due Marketing Campaigns (every 60s)
  setInterval(() => {
    automationService.runScheduledAutomations().catch((err) => {
      logger.error(`Scheduled automation error: ${String(err)}`);
    });
    marketingService.dispatchDueScheduledCampaigns().catch((err) => {
      logger.error(`Scheduled campaign dispatch error: ${String(err)}`);
    });
  }, 60000);

  // 1c. Automated Daily S3 Database Backup (checks every 6h; runs if >= 20h since last backup)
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

  // 2. Media Pipeline Worker (HLS + VTT Captions)
  const mediaWorker = new Worker(
    QUEUE_NAMES.MEDIA,
    async (job: Job<{ mediaAssetId?: string }>) => {
      if (job.data.mediaAssetId) {
        logger.log(`Processing media upload=${job.data.mediaAssetId}`);
        await automationService.processMediaUpload(job.data.mediaAssetId);
      }
    },
    { connection, concurrency: 4 },
  );

  // 3. Certificate Generation Worker
  const certWorker = new Worker(
    QUEUE_NAMES.CERTIFICATES,
    async (job: Job<{ enrollmentId: string; courseId?: string }>) => {
      logger.log(`Issuing certificate for enrollment=${job.data.enrollmentId}`);
      await certificatesService.issueForEnrollment(job.data.enrollmentId);
      if (job.data.courseId) {
        await automationService.evaluateCourseRules(job.data.courseId, 'course.completed', job.data);
      }
    },
    { connection, concurrency: 5 },
  );

  // 4. Smart Mail Delivery Worker (SMTP / Mailpit / SES)
  const mailWorker = new Worker(
    QUEUE_NAMES.MAIL,
    async (job: Job<MailJobPayload>) => {
      await mailService.deliverQueuedEmail(job.data);
    },
    { connection, concurrency: 10 },
  );

  // 5. Automation & AI Orchestration Worker
  const automationWorker = new Worker(
    QUEUE_NAMES.AUTOMATION,
    async (job: Job<Record<string, unknown>>) => {
      logger.log(`Processing automation event=${job.name} job=${job.id}`);
      if (job.name === 'submission.ai_grade_requested' && typeof job.data.submissionId === 'string') {
        await automationService.gradeSubmissionWithAi(job.data.submissionId);
      } else if (
        job.name === 'enrollment.milestone_reached' &&
        typeof job.data.enrollmentId === 'string' &&
        typeof job.data.milestonePct === 'number'
      ) {
        await automationService.sendMilestoneEncouragement(
          job.data.enrollmentId,
          job.data.milestonePct,
        );
      } else if (
        job.name === 'marketing.campaign_dispatch' &&
        typeof job.data.organizationId === 'string' &&
        typeof job.data.campaignId === 'string'
      ) {
        await marketingService.executeCampaignDispatch(job.data.organizationId, job.data.campaignId);
      } else if (typeof job.data.courseId === 'string') {
        await automationService.evaluateCourseRules(job.data.courseId, job.name, job.data);
      }
    },
    { connection, concurrency: 10 },
  );

  // 6. HMAC-Signed Outbound Webhooks Worker
  const webhookWorker = new Worker(
    QUEUE_NAMES.WEBHOOKS,
    async (job: Job<{ deliveryId: string }>) => {
      await webhooksService.deliverWebhookJob(job.data.deliveryId);
    },
    { connection, concurrency: 10 },
  );

  const workers = [mediaWorker, certWorker, mailWorker, automationWorker, webhookWorker];

  // Route permanently failed jobs to Dead-Letter Queue
  for (const w of workers) {
    w.on('failed', async (job, err) => {
      if (job && job.attemptsMade >= (job.opts.attempts ?? 5)) {
        await redisService.queues[QUEUE_NAMES.DEAD_LETTER].add('dlq', {
          sourceQueue: w.name,
          jobName: job.name,
          data: job.data,
          error: err.message,
        });
      }
    });
  }

  const shutdown = async (signal: string) => {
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
