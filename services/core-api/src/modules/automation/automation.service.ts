import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MediaStatus, Prisma, SubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createRule(
    courseId: string,
    dto: { trigger: string; actionType: string; configJson: Prisma.InputJsonValue },
  ) {
    return this.prisma.automationRule.create({
      data: {
        courseId,
        trigger: dto.trigger,
        actionType: dto.actionType,
        configJson: dto.configJson,
      },
    });
  }

  async listCourseRules(courseId: string) {
    return this.prisma.automationRule.findMany({
      where: { courseId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async toggleRule(ruleId: string, isActive: boolean) {
    const rule = await this.prisma.automationRule.findUnique({ where: { id: ruleId } });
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
    const firstQuestion = submission.assessment.questions[0];
    const answers = submission.answersJson as Record<string, string>;
    const studentAnswer = firstQuestion ? answers[firstQuestion.id] || JSON.stringify(answers) : JSON.stringify(answers);

    const res = await fetch(`${aiUrl}/ai/grade/submission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        await fetch(cfg.url, {
          method: 'POST',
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

  /** Transitions MediaAsset through transcoding to READY with HLS manifest & VTT caption keys. */
  async processMediaUpload(mediaAssetId: string): Promise<void> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaAssetId } });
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
    this.logger.log(`MediaAsset ready: ${mediaAssetId} -> ${baseKey}/master.m3u8`);
  }
}
