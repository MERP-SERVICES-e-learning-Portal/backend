import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

export interface StripeCheckoutResult {
  authorizationUrl: string;
  sessionId: string;
}

export interface StripeVerifyResult {
  paid: boolean;
  sessionId: string;
  amountCents: number;
  currency: string;
  orderId?: string;
}

@Injectable()
export class StripeProvider {
  private get secretKey(): string {
    return process.env.STRIPE_SECRET_KEY || '';
  }

  private get webhookSecret(): string {
    return process.env.STRIPE_WEBHOOK_SECRET || '';
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  async createCheckoutSession(input: {
    email: string;
    amountCents: number;
    currency: string;
    courseTitle: string;
    orderId: string;
    successUrl: string;
    cancelUrl: string;
  }): Promise<StripeCheckoutResult> {
    if (!this.secretKey) {
      throw new ServiceUnavailableException('STRIPE_SECRET_KEY is not configured.');
    }

    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('customer_email', input.email);
    params.set('success_url', input.successUrl);
    params.set('cancel_url', input.cancelUrl);
    params.set('client_reference_id', input.orderId);
    params.set('metadata[orderId]', input.orderId);
    params.set('line_items[0][quantity]', '1');
    params.set('line_items[0][price_data][currency]', (input.currency || 'USD').toLowerCase());
    params.set('line_items[0][price_data][unit_amount]', String(input.amountCents));
    params.set('line_items[0][price_data][product_data][name]', input.courseTitle);

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = (await res.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!res.ok || !data.id || !data.url) {
      throw new ServiceUnavailableException(
        data.error?.message || `Stripe session creation failed (HTTP ${res.status})`,
      );
    }

    return { authorizationUrl: data.url, sessionId: data.id };
  }

  async retrieveSession(sessionId: string): Promise<StripeVerifyResult> {
    if (!this.secretKey) {
      throw new ServiceUnavailableException('STRIPE_SECRET_KEY is not configured.');
    }

    const res = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      { headers: { Authorization: `Bearer ${this.secretKey}` } },
    );

    const data = (await res.json()) as {
      id?: string;
      payment_status?: string;
      amount_total?: number;
      currency?: string;
      client_reference_id?: string;
      metadata?: { orderId?: string };
    };

    if (!res.ok || !data.id) {
      return { paid: false, sessionId, amountCents: 0, currency: 'USD' };
    }

    return {
      paid: data.payment_status === 'paid',
      sessionId: data.id,
      amountCents: Number(data.amount_total || 0),
      currency: (data.currency || 'USD').toUpperCase(),
      orderId: data.metadata?.orderId || data.client_reference_id,
    };
  }

  verifyWebhookSignature(rawBody: Buffer, sigHeader: string | undefined): boolean {
    if (!this.webhookSecret || !sigHeader) return false;
    const parts = Object.fromEntries(
      sigHeader.split(',').map((part) => {
        const [k, ...rest] = part.trim().split('=');
        return [k, rest.join('=')];
      }),
    );
    const timestamp = Number(parts.t);
    const v1 = parts.v1;
    if (!timestamp || !v1) return false;
    if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) return false;

    const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
    const expected = createHmac('sha256', this.webhookSecret).update(signedPayload).digest('hex');
    const sigBuf = Buffer.from(v1);
    const expBuf = Buffer.from(expected);
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  }
}
