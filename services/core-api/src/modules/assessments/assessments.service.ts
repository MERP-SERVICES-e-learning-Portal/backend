import { Injectable, NotFoundException } from '@nestjs/common';
import { AssessmentType, OutboxStatus, Prisma, SubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AssessmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async createAssessment(
    lessonId: string,
    dto: {
      title: string;
      type: AssessmentType;
      passingScore?: number;
      rubricJson?: Prisma.InputJsonValue;
      questions: Array<{
        prompt: string;
        optionsJson?: Prisma.InputJsonValue;
        correctAnswer?: string;
        points?: number;
      }>;
    },
  ) {
    return this.prisma.assessment.create({
      data: {
        lessonId,
        title: dto.title,
        type: dto.type,
        passingScore: dto.passingScore ?? 70,
        rubricJson: dto.rubricJson,
        questions: {
          create: dto.questions.map((q, idx) => ({
            prompt: q.prompt,
            optionsJson: q.optionsJson,
            correctAnswer: q.correctAnswer,
            points: q.points ?? 1,
            sortOrder: idx + 1,
          })),
        },
      },
      include: { questions: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  /** Student-safe assessment view that omits correctAnswer. */
  async getAssessmentForStudent(assessmentId: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        questions: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, prompt: true, optionsJson: true, points: true, sortOrder: true },
        },
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    return assessment;
  }

  async listSubmissions(assessmentId: string) {
    return this.prisma.submission.findMany({
      where: { assessmentId },
      include: {
        grade: true,
        enrollment: { include: { user: { select: { id: true, fullName: true, email: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  async listCourseAssessments(organizationId: string, courseId: string) {
    return this.prisma.assessment.findMany({
      where: { lesson: { module: { course: { id: courseId, organizationId } } } },
      include: {
        lesson: { select: { id: true, title: true } },
        _count: { select: { submissions: true, questions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async submitAssessment(
    enrollmentId: string,
    assessmentId: string,
    answers: Record<string, string>,
  ) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: { questions: true },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');

    if (assessment.type === AssessmentType.QUIZ) {
      let score = 0;
      let maxScore = 0;
      for (const q of assessment.questions) {
        maxScore += q.points;
        if (q.correctAnswer && answers[q.id]?.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()) {
          score += q.points;
        }
      }
      const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
      const passed = pct >= assessment.passingScore;

      return this.prisma.$transaction(async (tx) => {
        const submission = await tx.submission.create({
          data: {
            enrollmentId,
            assessmentId,
            answersJson: answers,
            status: SubmissionStatus.GRADED,
          },
        });
        const grade = await tx.grade.create({
          data: {
            submissionId: submission.id,
            score,
            maxScore,
            passed,
            gradedByAi: false,
            feedback: passed ? 'Passed automatically.' : 'Score below passing threshold.',
          },
        });

        if (!passed) {
          await tx.outboxEvent.create({
            data: {
              aggregateType: 'Submission',
              aggregateId: submission.id,
              eventType: 'assessment.failed',
              payload: { enrollmentId, assessmentId, submissionId: submission.id, pct },
              status: OutboxStatus.PENDING,
            },
          });
        }

        return { submission, grade };
      });
    }

    // Route open-ended assignments to AI rubric grader via Outbox
    return this.prisma.$transaction(async (tx) => {
      const submission = await tx.submission.create({
        data: {
          enrollmentId,
          assessmentId,
          answersJson: answers,
          status: SubmissionStatus.GRADING,
        },
      });
      await tx.outboxEvent.create({
        data: {
          aggregateType: 'Submission',
          aggregateId: submission.id,
          eventType: 'submission.ai_grade_requested',
          payload: { submissionId: submission.id, assessmentId, enrollmentId },
          status: OutboxStatus.PENDING,
        },
      });
      return { submission, status: 'QUEUED_FOR_AI_GRADING' };
    });
  }
}
