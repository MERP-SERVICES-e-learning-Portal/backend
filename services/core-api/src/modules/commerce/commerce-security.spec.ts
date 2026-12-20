import assert from 'node:assert/strict';
import test from 'node:test';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AssessmentsService } from '../assessments/assessments.service';
import { CommerceService } from './commerce.service';
import { CommercialPlansService } from './commercial-plans.service';

test('settlePaystackReference rejects amount and currency mismatches', async () => {
  let confirmCalls = 0;
  const prisma = {
    order: {
      findUnique: async () => ({
        id: 'ord_1',
        amountCents: 2500000,
        currency: 'NGN',
        status: 'PENDING',
      }),
    },
  };
  const paystack = {
    verifyTransaction: async () => ({
      paid: true,
      reference: 'merp_ord_1',
      amountKobo: 100, // underpaid
      currency: 'NGN',
    }),
  };
  const svc = new CommerceService(prisma as never, paystack as never, {} as never);
  (svc as unknown as { confirmOrderPayment: () => Promise<void> }).confirmOrderPayment = async () => {
    confirmCalls += 1;
  };

  const result = await svc.settlePaystackReference('merp_ord_1');
  assert.deepEqual(result, { settled: false, reason: 'amount_mismatch' });
  assert.equal(confirmCalls, 0);
});

test('acceptTeamInvite blocks accepting another user email seat', async () => {
  const prisma = {
    teamSeatInvite: {
      findUnique: async () => ({
        id: 'inv_1',
        email: 'alice@company.com',
        status: 'PENDING',
        license: { organizationId: 'org_1', status: 'PAID' },
      }),
    },
    user: {
      findUnique: async () => ({
        email: 'mallory@company.com',
        organizationId: 'org_1',
      }),
    },
  };
  const svc = new CommercialPlansService(prisma as never, {} as never, {} as never);
  await assert.rejects(() => svc.acceptTeamInvite('usr_mallory', 'tok_1'), ForbiddenException);
});

test('submitAssessment blocks cross-course assessment IDOR', async () => {
  const prisma = {
    enrollment: {
      findFirst: async () => ({ id: 'enr_1', courseId: 'course_A' }),
    },
    submission: {
      findFirst: async () => null,
    },
    assessment: {
      findUnique: async () => ({
        id: 'asmt_B',
        questions: [],
        lesson: { module: { courseId: 'course_B' } },
      }),
    },
  };
  const svc = new AssessmentsService(prisma as never);
  await assert.rejects(
    () => svc.submitAssessment('usr_1', 'enr_1', 'asmt_B', {}),
    NotFoundException,
  );
});
