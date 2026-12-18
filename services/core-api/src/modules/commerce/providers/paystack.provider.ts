import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';

export interface PaystackInitResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface PaystackVerifyResult {
  paid: boolean;
  reference: string;
  amountKobo: number;
  currency: string;
  orderId?: string;
}

@Injectable()
export class PaystackProvider {
  private get secretKey(): string {
    return process.env.PAYSTACK_SECRET_KEY || '';
  }

  isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  async initializeTransaction(input: {
    email: string;
    amountKobo: number;
    currency: string;
    reference: string;
    callbackUrl?: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaystackInitResult> {
    if (!this.secretKey) {
      throw new ServiceUnavailableException('PAYSTACK_SECRET_KEY is not configured.');
    }

    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: input.currency || 'NGN',
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });

    const data = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    };

    if (!res.ok || !data.status || !data.data?.authorization_url) {
      throw new ServiceUnavailableException(
        data.message || `Paystack initialization failed (HTTP ${res.status})`,
      );
    }

    return {
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code || '',
      reference: data.data.reference || input.reference,
    };
  }

  async verifyTransaction(reference: string): Promise<PaystackVerifyResult> {
    if (!this.secretKey) {
      throw new ServiceUnavailableException('PAYSTACK_SECRET_KEY is not configured.');
    }

    const res = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}` },
      },
    );

    const data = (await res.json()) as {
      status?: boolean;
      data?: {
        status?: string;
        reference?: string;
        amount?: number;
        currency?: string;
        metadata?: { orderId?: string };
      };
    };

    if (!res.ok || !data.status || !data.data) {
      return { paid: false, reference, amountKobo: 0, currency: 'NGN' };
    }

    return {
      paid: data.data.status === 'success',
      reference: data.data.reference || reference,
      amountKobo: Number(data.data.amount || 0),
      currency: (data.data.currency || 'NGN').toUpperCase(),
      orderId: data.data.metadata?.orderId,
    };
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string | undefined): boolean {
    if (!this.secretKey || !signature) return false;
    const expected = createHmac('sha512', this.secretKey).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
  }
}
