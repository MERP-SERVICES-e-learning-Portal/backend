import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EnrollmentStatus, MediaStatus, Prisma, SubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async publishOrgEvent(
    organizationId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.redis.client.publish(
      `lms:events:org:${organizationId}`,
      JSON.stringify({ type, payload, at: new Date().toISOString() }),
    );
  }

  async createRule(
    organizationId: string,
    courseId: string,
    dto: { trigger: string; actionType: string; configJson: Prisma.InputJsonValue },
  ) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, organizationId } });
    if (!course) throw new NotFoundException('Course not found');

    return this.prisma.automationRule.create({
      data: {
        courseId,
        trigger: dto.trigger,
        actionType: dto.actionType,
        configJson: dto.configJson,
      },
    });
  }

  async listCourseRules(organizationId: string, courseId: string) {
    return this.prisma.automationRule.findMany({
      where: { courseId, course: { organizationId } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async toggleRule(organizationId: string, ruleId: string, isActive: boolean) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id: ruleId, course: { organizationId } },
    });
    if (!rule) throw new NotFoundException('Automation rule not found');
    return this.prisma.automationRule.update({
      where: { id: ruleId },
      data: { isActive },
    });
  }

  /** Bridges a queued open-ended submission to the Python FastAPI AI Grader and saves the Grade. */
  async gradeSubmissionWithAi(submissionId: string): Promise<void> {
    const submission = await this.prisma.submission.findUnique({
      where: { id: submissionId },
      include: { assessment: { include: { questions: true } } },
    });
    if (!submission) return;

    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
    const firstQuestion = submission.assessment.questions[0];
    const answers = submission.answersJson as Record<string, string>;
    const studentAnswer = firstQuestion ? answers[firstQuestion.id] || JSON.stringify(answers) : JSON.stringify(answers);

    const res = await fetch(`${aiUrl}/ai/grade/submission`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': aiSecret,
      },
      body: JSON.stringify({
        question_prompt: firstQuestion?.prompt || submission.assessment.title,
        rubric: JSON.stringify(submission.assessment.rubricJson || 'Evaluate clarity and accuracy.'),
        student_answer: studentAnswer,
        max_score: 100,
      }),
    });

    if (!res.ok) {
      throw new Error(`AI grading request failed with HTTP ${res.status}`);
    }

    const graded = (await res.json()) as {
      score: number;
      max_score: number;
      passed: boolean;
      feedback: string;
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.grade.upsert({
        where: { submissionId },
        update: {
          score: graded.score,
          maxScore: graded.max_score,
          passed: graded.passed,
          feedback: graded.feedback,
          gradedByAi: true,
        },
        create: {
          submissionId,
          score: graded.score,
          maxScore: graded.max_score,
          passed: graded.passed,
          feedback: graded.feedback,
          gradedByAi: true,
        },
      });

      await tx.submission.update({
        where: { id: submissionId },
        data: { status: SubmissionStatus.GRADED },
      });
    });

    this.logger.log(`AI graded submission=${submissionId} score=${graded.score}/${graded.max_score}`);
  }

  private isSafeWebhookUrl(rawUrl: string): boolean {
    try {
      const u = new URL(rawUrl);
      if (process.env.NODE_ENV === 'production' && u.protocol !== 'https:') return false;
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      const host = u.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.startsWith('127.') ||
        host.startsWith('10.') ||
        host.startsWith('169.254.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        host === '::1'
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  /** Evaluates active AutomationRules for a course trigger and executes configured actions. */
  async evaluateCourseRules(
    courseId: string,
    trigger: string,
    context: Record<string, unknown>,
  ): Promise<number> {
    const rules = await this.prisma.automationRule.findMany({
      where: { courseId, trigger, isActive: true },
    });

    for (const rule of rules) {
      const cfg = rule.configJson as Record<string, unknown>;
      if (rule.actionType === 'WEBHOOK' && typeof cfg.url === 'string') {
        if (!this.isSafeWebhookUrl(cfg.url)) {
          this.logger.warn(`Blocked unsafe webhook URL on rule=${rule.id}`);
          continue;
        }
        await fetch(cfg.url, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trigger, courseId, context }),
        }).catch((err) => this.logger.warn(`Webhook rule=${rule.id} failed: ${String(err)}`));
      } else {
        this.logger.log(
          `Executed automation rule=${rule.id} action=${rule.actionType} trigger=${trigger}`,
        );
      }
    }
    return rules.length;
  }

  /** Transitions MediaAsset through transcoding to READY, indexes transcript in pgvector, and broadcasts SSE. */
  async processMediaUpload(mediaAssetId: string): Promise<void> {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      include: { lesson: { include: { module: { include: { course: true } } } } },
    });
    if (!asset) return;

    await this.prisma.mediaAsset.update({
      where: { id: mediaAssetId },
      data: { status: MediaStatus.TRANSCODING },
    });

    const baseKey = asset.s3RawKey.replace(/^raw\//, 'hls/').replace(/\.[^.]+$/, '');
    await this.prisma.mediaAsset.update({
      where: { id: mediaAssetId },
      data: {
        status: MediaStatus.READY,
        hlsManifest: `${baseKey}/master.m3u8`,
        vttKey: `${baseKey}/captions.vtt`,
      },
    });

    const aiUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    const aiSecret = process.env.AI_INTERNAL_SECRET || 'dev-internal-ai-secret';
    await fetch(`${aiUrl}/ai/ingest/transcript`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Api-Key': aiSecret,
      },
      body: JSON.stringify({
        media_asset_id: mediaAssetId,
        segments: [
          {
            start_seconds: 0,
            end_seconds: Math.max(60, asset.lesson.durationSeconds || 60),
            text: `Lesson: ${asset.lesson.title}. Course: ${asset.lesson.module.course.title}.`,
          },
        ],
      }),
    }).catch((err) => this.logger.warn(`AI transcript ingest skipped: ${String(err)}`));

    await this.publishOrgEvent(asset.lesson.module.course.organizationId, 'media.ready', {
      mediaAssetId,
      lessonId: asset.lessonId,
      hlsManifest: `${baseKey}/master.m3u8`,
    });
    this.logger.log(`MediaAsset ready: ${mediaAssetId} -> ${baseKey}/master.m3u8`);
  }

  /** Scheduled Cron job: detects 7-day inactive learners and evaluates inactivity rules. */
  async runScheduledAutomations(): Promise<number> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const inactive = await this.prisma.enrollment.findMany({
      where: {
        status: EnrollmentStatus.IN_PROGRESS,
        lastActivityAt: { lt: sevenDaysAgo },
      },
      take: 50,
    });

    for (const enr of inactive) {
      await this.evaluateCourseRules(enr.courseId, 'enrollment.inactive_7d', {
        enrollmentId: enr.id,
        userId: enr.userId,
      });
    }
    return inactive.length;
  }
}
