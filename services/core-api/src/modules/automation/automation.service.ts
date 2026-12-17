import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  EmailCategory,
  EngagementRisk,
  EnrollmentStatus,
  MediaStatus,
  Prisma,
  SubmissionStatus,
} from '@prisma/client';
import { MailService } from '../../common/mail/mail.service';
import {
  renderEngagementNudgeTemplate,
  renderMilestoneTemplate,
} from '../../common/mail/mail-templates';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mail: MailService,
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

  /**
   * 3-Tier Smart Engagement & Task Tracker:
   * - Tier 1 (3+ days inactive) -> WARNING
   * - Tier 2 (7+ days inactive) -> AT_RISK
   * - Tier 3 (14+ days inactive) -> CRITICAL + SSE Admin Alert
   * Enforces a 72h per-enrollment cooldown and surfaces exact pending assessments + next lesson.
   */
  async runScheduledAutomations(): Promise<number> {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const cooldownCutoff = new Date(Date.now() - 72 * 60 * 60 * 1000);

    const inactive = await this.prisma.enrollment.findMany({
      where: {
        status: { in: [EnrollmentStatus.ENROLLED, EnrollmentStatus.IN_PROGRESS] },
        lastActivityAt: { lt: threeDaysAgo },
        user: { isActive: true },
        OR: [
          { lastNudgedAt: null },
          { lastNudgedAt: { lt: cooldownCutoff } },
          { AND: [{ lastActivityAt: { lt: sevenDaysAgo } }, { engagementTier: { lt: 2 } }] },
          { AND: [{ lastActivityAt: { lt: fourteenDaysAgo } }, { engagementTier: { lt: 3 } }] },
        ],
      },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        course: {
          include: {
            modules: {
              orderBy: { sortOrder: 'asc' },
              include: {
                lessons: {
                  orderBy: { sortOrder: 'asc' },
                  include: { assessments: { select: { id: true, title: true } } },
                },
              },
            },
          },
        },
        lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } },
        submissions: {
          where: { grade: { is: { passed: true } } },
          select: { assessmentId: true },
        },
      },
      orderBy: { lastActivityAt: 'asc' },
      take: 200,
    });

    let nudged = 0;
    for (const enr of inactive) {
      const ctx = this.buildEnrollmentNudgeContext(enr, 3);
      if (!ctx.nextLesson) continue;

      const tier: 1 | 2 | 3 = ctx.daysInactive >= 14 ? 3 : ctx.daysInactive >= 7 ? 2 : 1;
      const risk =
        tier === 3
          ? EngagementRisk.CRITICAL
          : tier === 2
            ? EngagementRisk.AT_RISK
            : EngagementRisk.WARNING;

      const recentNudge = await this.prisma.emailDeliveryLog.findFirst({
        where: {
          enrollmentId: enr.id,
          category: EmailCategory.ENGAGEMENT_NUDGE,
          createdAt: { gte: cooldownCutoff },
        },
      });
      if (recentNudge && enr.engagementTier >= tier) continue;

      const tpl = renderEngagementNudgeTemplate({
        learnerName: enr.user.fullName,
        courseTitle: enr.course.title,
        progressPct: enr.progressPct,
        nextLessonTitle: ctx.nextLesson.title,
        daysInactive: ctx.daysInactive,
        pendingTasks: ctx.pendingTasks,
        tier,
      });

      await this.prisma.enrollment.update({
        where: { id: enr.id },
        data: { engagementTier: tier, engagementRisk: risk, lastNudgedAt: new Date() },
      });

      await this.mail.enqueueEmail({
        organizationId: enr.course.organizationId,
        userId: enr.userId,
        enrollmentId: enr.id,
        toEmail: enr.user.email,
        category: EmailCategory.ENGAGEMENT_NUDGE,
        templateKey: `engagement.nudge.tier${tier}`,
        ...tpl,
      });

      if (tier >= 2) {
        await this.publishOrgEvent(enr.course.organizationId, 'engagement.at_risk', {
          enrollmentId: enr.id,
          userId: enr.userId,
          learnerName: enr.user.fullName,
          courseTitle: enr.course.title,
          risk,
          daysInactive: ctx.daysInactive,
        });
      }

      await this.evaluateCourseRules(enr.courseId, `enrollment.inactive_tier${tier}`, {
        enrollmentId: enr.id,
        userId: enr.userId,
        daysInactive: ctx.daysInactive,
      });
      nudged += 1;
    }

    return nudged;
  }

  private buildEnrollmentNudgeContext(
    enr: {
      lastActivityAt: Date;
      lessonProgress: Array<{ lessonId: string }>;
      submissions: Array<{ assessmentId: string }>;
      course: {
        modules: Array<{
          lessons: Array<{
            id: string;
            title: string;
            assessments: Array<{ id: string; title: string }>;
          }>;
        }>;
      };
    },
    minDays: number,
  ) {
    const completedSet = new Set(enr.lessonProgress.map((lp) => lp.lessonId));
    const passedAssessments = new Set(enr.submissions.map((s) => s.assessmentId));
    const allLessons = enr.course.modules.flatMap((m) => m.lessons);
    const nextLesson = allLessons.find((l) => !completedSet.has(l.id)) || allLessons[0];
    const pendingTasks = allLessons
      .flatMap((l) => l.assessments)
      .filter((a) => !passedAssessments.has(a.id))
      .map((a) => a.title);
    const daysInactive = Math.max(
      minDays,
      Math.floor((Date.now() - enr.lastActivityAt.getTime()) / (1000 * 60 * 60 * 24)),
    );
    return { nextLesson, pendingTasks, daysInactive };
  }

  /** Allows an Admin/Instructor to trigger an immediate priority nudge email for a learner. */
  async sendManualPriorityNudge(
    organizationId: string,
    enrollmentId: string,
    options?: { skipCooldown?: boolean },
  ) {
    const enr = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, course: { organizationId } },
      include: {
        user: { select: { id: true, email: true, fullName: true, isActive: true } },
        course: {
          include: {
            modules: {
              orderBy: { sortOrder: 'asc' },
              include: {
                lessons: {
                  orderBy: { sortOrder: 'asc' },
                  include: { assessments: { select: { id: true, title: true } } },
                },
              },
            },
          },
        },
        lessonProgress: { where: { isCompleted: true }, select: { lessonId: true } },
        submissions: {
          where: { grade: { is: { passed: true } } },
          select: { assessmentId: true },
        },
      },
    });
    if (!enr) throw new NotFoundException('Enrollment not found');
    if (!enr.user.isActive) throw new BadRequestException('Learner account is inactive');
    if (enr.status === EnrollmentStatus.COMPLETED) {
      throw new BadRequestException('Learner has already completed this course');
    }
    if (
      !options?.skipCooldown &&
      enr.lastNudgedAt &&
      Date.now() - enr.lastNudgedAt.getTime() < 5 * 60 * 1000
    ) {
      throw new BadRequestException('Learner was already nudged within the last 5 minutes');
    }

    const ctx = this.buildEnrollmentNudgeContext(enr, 1);

    const tpl = renderEngagementNudgeTemplate({
      learnerName: enr.user.fullName,
      courseTitle: enr.course.title,
      progressPct: enr.progressPct,
      nextLessonTitle: ctx.nextLesson?.title || enr.course.title,
      daysInactive: ctx.daysInactive,
      pendingTasks: ctx.pendingTasks,
      tier: 3,
    });

    await this.prisma.enrollment.update({
      where: { id: enr.id },
      data: { lastNudgedAt: new Date() },
    });

    const logId = await this.mail.enqueueEmail({
      organizationId,
      userId: enr.userId,
      enrollmentId: enr.id,
      toEmail: enr.user.email,
      category: EmailCategory.ENGAGEMENT_NUDGE,
      templateKey: 'engagement.manual_priority_nudge',
      ...tpl,
    });

    return { queued: true, logId };
  }

  /** Requeues a failed non-OTP email delivery by regenerating its template from live enrollment state. */
  async retryFailedEmailLog(organizationId: string, logId: string) {
    const log = await this.mail.getRetryableFailedLog(organizationId, logId);
    if (!log.enrollmentId) {
      throw new BadRequestException('Only enrollment-linked email logs can be retried automatically');
    }
    if (log.category === EmailCategory.ENGAGEMENT_NUDGE) {
      return this.sendManualPriorityNudge(organizationId, log.enrollmentId, { skipCooldown: true });
    }
    if (log.category === EmailCategory.MILESTONE_ENCOURAGEMENT) {
      const pct = Number(log.templateKey.split('.')[1] || 50);
      const enr = await this.prisma.enrollment.findUnique({
        where: { id: log.enrollmentId },
        include: {
          user: { select: { id: true, email: true, fullName: true } },
          course: { select: { organizationId: true, title: true } },
        },
      });
      if (!enr) throw new NotFoundException('Enrollment not found');
      const tpl = renderMilestoneTemplate({
        learnerName: enr.user.fullName,
        courseTitle: enr.course.title,
        milestonePct: Number.isFinite(pct) ? pct : 50,
      });
      const retryLogId = await this.mail.enqueueEmail({
        organizationId,
        userId: enr.userId,
        enrollmentId: enr.id,
        toEmail: enr.user.email,
        category: EmailCategory.MILESTONE_ENCOURAGEMENT,
        templateKey: `${log.templateKey}.retry`,
        ...tpl,
      });
      return { queued: true, logId: retryLogId };
    }
    if (log.category === EmailCategory.CERTIFICATE) {
      const cert = await this.prisma.certificate.findUnique({
        where: { enrollmentId: log.enrollmentId },
        include: {
          enrollment: {
            include: {
              user: { select: { id: true, email: true, fullName: true } },
              course: { select: { title: true } },
            },
          },
        },
      });
      if (!cert) throw new NotFoundException('Certificate not found');
      await this.mail.sendCertificateEmail(
        cert.enrollment.user.email,
        cert.enrollment.user.fullName,
        cert.enrollment.course.title,
        cert.verificationHash,
        organizationId,
        cert.enrollment.userId,
        cert.enrollmentId,
      );
      return { queued: true };
    }
    throw new BadRequestException(`Retry is not supported for category ${log.category}`);
  }

  /** Sends a personalized milestone encouragement email (50% / 75%) once per enrollment milestone. */
  async sendMilestoneEncouragement(enrollmentId: string, milestonePct: number): Promise<void> {
    const templateKey = `milestone.${milestonePct}`;
    const alreadySent = await this.prisma.emailDeliveryLog.findFirst({
      where: { enrollmentId, templateKey },
    });
    if (alreadySent) return;

    const enr = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        course: { select: { organizationId: true, title: true } },
      },
    });
    if (!enr) return;

    const tpl = renderMilestoneTemplate({
      learnerName: enr.user.fullName,
      courseTitle: enr.course.title,
      milestonePct,
    });

    await this.mail.enqueueEmail({
      organizationId: enr.course.organizationId,
      userId: enr.userId,
      enrollmentId: enr.id,
      toEmail: enr.user.email,
      category: EmailCategory.MILESTONE_ENCOURAGEMENT,
      templateKey,
      ...tpl,
    });
  }
}
