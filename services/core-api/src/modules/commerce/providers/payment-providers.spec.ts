import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { PaystackProvider } from './paystack.provider';
import { StripeProvider } from './stripe.provider';

test('PaystackProvider verifies HMAC-SHA512 webhook signatures', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_paystack_unit_secret';
  const provider = new PaystackProvider();
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'ref_1' } }));
  const sig = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(body).digest('hex');

  assert.equal(provider.verifyWebhookSignature(body, sig), true);
  assert.equal(provider.verifyWebhookSignature(body, 'invalid_sig'), false);
});

test('StripeProvider verifies HMAC-SHA256 stripe-signature headers with timestamp', () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_stripe_unit_secret';
  const provider = new StripeProvider();
  const body = Buffer.from(JSON.stringify({ type: 'checkout.session.completed' }));
  const ts = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET)
    .update(`${ts}.${body.toString('utf8')}`)
    .digest('hex');

  assert.equal(provider.verifyWebhookSignature(body, `t=${ts},v1=${v1}`), true);
  assert.equal(provider.verifyWebhookSignature(body, `t=${ts - 600},v1=${v1}`), false);
});
