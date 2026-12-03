import { OutboxStatus } from '@prisma/client';
import { OutboxService } from './outbox.service';

describe('OutboxService', () => {
  it('dispatches pending events to mapped BullMQ queues and marks them PUBLISHED', async () => {
    const addMock = jest.fn().mockResolvedValue(undefined);
    const updateMock = jest.fn().mockResolvedValue(undefined);
    const findManyMock = jest.fn().mockResolvedValue([
      {
        id: 'evt-1',
        eventType: 'course.completed',
        payload: { enrollmentId: 'enr-1' },
        attempts: 0,
      },
    ]);

    const prismaMock = {
      outboxEvent: { findMany: findManyMock, update: updateMock },
    } as never;

    const redisMock = {
      queues: {
        'lms-certificates': { add: addMock },
        'lms-automation': { add: addMock },
      },
    } as never;

    const service = new OutboxService(prismaMock, redisMock);
    const count = await service.dispatchPendingEvents();

    expect(count).toBe(1);
    expect(addMock).toHaveBeenCalledWith(
      'course.completed',
      { enrollmentId: 'enr-1' },
      { jobId: 'evt-1' },
    );
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'evt-1' },
        data: expect.objectContaining({ status: OutboxStatus.PUBLISHED }),
      }),
    );
  });
});
