import { Injectable, NotFoundException } from '@nestjs/common';
import { AssessmentType, OutboxStatus, SubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AssessmentsService {
  constructor(private readonly prisma: PrismaService) {}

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
