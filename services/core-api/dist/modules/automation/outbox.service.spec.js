"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const outbox_service_1 = require("./outbox.service");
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
        };
        const redisMock = {
            queues: {
                'lms-certificates': { add: addMock },
                'lms-automation': { add: addMock },
            },
        };
        const service = new outbox_service_1.OutboxService(prismaMock, redisMock);
        const count = await service.dispatchPendingEvents();
        expect(count).toBe(1);
        expect(addMock).toHaveBeenCalledWith('course.completed', { enrollmentId: 'enr-1' }, { jobId: 'evt-1' });
        expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'evt-1' },
            data: expect.objectContaining({ status: client_1.OutboxStatus.PUBLISHED }),
        }));
    });
});
//# sourceMappingURL=outbox.service.spec.js.map