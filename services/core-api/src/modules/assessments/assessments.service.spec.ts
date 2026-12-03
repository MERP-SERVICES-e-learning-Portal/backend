import { AssessmentType, OutboxStatus, SubmissionStatus } from '@prisma/client';
import { AssessmentsService } from './assessments.service';

describe('AssessmentsService', () => {
  it('auto-grades QUIZ submissions and emits assessment.failed outbox event when below passingScore', async () => {
    const submissionCreate = jest.fn().mockResolvedValue({ id: 'sub-1' });
    const gradeCreate = jest.fn().mockResolvedValue({ id: 'grd-1', score: 0, maxScore: 10, passed: false });
    const outboxCreate = jest.fn().mockResolvedValue({ id: 'out-1' });

    const prismaMock = {
      assessment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'asm-1',
          type: AssessmentType.QUIZ,
          passingScore: 70,
          questions: [{ id: 'q1', correctAnswer: 'A', points: 10 }],
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          submission: { create: submissionCreate },
          grade: { create: gradeCreate },
          outboxEvent: { create: outboxCreate },
        }),
      ),
    } as never;

    const service = new AssessmentsService(prismaMock);
    const result = await service.submitAssessment('enr-1', 'asm-1', { q1: 'B' });

    expect(result).toHaveProperty('grade');
    expect(submissionCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: SubmissionStatus.GRADED }),
      }),
    );
    expect(outboxCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'assessment.failed',
          status: OutboxStatus.PENDING,
        }),
      }),
    );
  });
});
