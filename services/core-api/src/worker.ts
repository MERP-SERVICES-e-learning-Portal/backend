import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Job, Worker } from 'bullmq';
import { AppModule } from './app.module';
import { MailService, type MailJobPayload } from './common/mail/mail.service';
import { QUEUE_NAMES, RedisService } from './common/redis/redis.service';
import { AutomationService } from './modules/automation/automation.service';
import { OutboxService } from './modules/automation/outbox.service';
import { CertificatesService } from './modules/certificates/certificates.service';

const logger = new Logger('LMSWorker');

async function startWorkers() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const outboxService = app.get(OutboxService);
  const automationService = app.get(AutomationService);
  const certificatesService = app.get(CertificatesService);
  const mailService = app.get(MailService);
  const redisService = app.get(RedisService);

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

  // 1b. Scheduled Cron Automations (every 60s)
  setInterval(() => {
    automationService.runScheduledAutomations().catch((err) => {
      logger.error(`Scheduled automation error: ${String(err)}`);
    });
  }, 60000);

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
      } else if (typeof job.data.courseId === 'string') {
        await automationService.evaluateCourseRules(job.data.courseId, job.name, job.data);
      }
    },
    { connection, concurrency: 10 },
  );

  // Route permanently failed jobs to Dead-Letter Queue
  for (const w of [mediaWorker, certWorker, mailWorker, automationWorker]) {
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

  logger.log('LMS Background Workers & Outbox Poller started');
}

startWorkers();
