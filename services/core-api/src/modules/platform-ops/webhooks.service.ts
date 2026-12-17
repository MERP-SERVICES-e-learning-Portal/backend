import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, WebhookDeliveryStatus } from '@prisma/client';
import { createHmac, randomBytes } from 'node:crypto';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QUEUE_NAMES, RedisService } from '../../common/redis/redis.service';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  signPayload(secret: string, timestamp: string, rawBody: string): string {
    return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  }

  async createEndpoint(
    organizationId: string,
    input: { url: string; description?: string; events: string[] },
  ) {
    const signingSecret = `whsec_${randomBytes(24).toString('hex')}`;
    return this.prisma.webhookEndpoint.create({
      data: {
        organizationId,
        url: input.url,
        description: input.description,
        signingSecret,
        events: input.events,
      },
    });
  }

  async listEndpoints(organizationId: string) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
    return endpoints.map((e) => ({
      ...e,
      signingSecret: `${e.signingSecret.slice(0, 10)}••••••••`,
    }));
  }

  async toggleEndpoint(organizationId: string, endpointId: string, isActive: boolean) {
    const existing = await this.prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, organizationId },
    });
    if (!existing) throw new NotFoundException('Webhook endpoint not found');
    return this.prisma.webhookEndpoint.update({
      where: { id: endpointId },
      data: { isActive },
    });
  }

  async deleteEndpoint(organizationId: string, endpointId: string) {
    const existing = await this.prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, organizationId },
    });
    if (!existing) throw new NotFoundException('Webhook endpoint not found');
    await this.prisma.webhookEndpoint.delete({ where: { id: endpointId } });
    return { deleted: true };
  }

  async listDeliveries(organizationId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where: Prisma.WebhookDeliveryWhereInput = { endpoint: { organizationId } };
    const [items, total] = await Promise.all([
      this.prisma.webhookDelivery.findMany({
        where,
        include: { endpoint: { select: { id: true, url: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.webhookDelivery.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, limit);
  }

  async dispatchEvent(
    organizationId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<number> {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        organizationId,
        isActive: true,
        OR: [{ events: { has: eventType } }, { events: { has: '*' } }],
      },
    });
    if (endpoints.length === 0) return 0;

    for (const ep of endpoints) {
      const delivery = await this.prisma.webhookDelivery.create({
        data: {
          endpointId: ep.id,
          eventType,
          payloadJson: payload as Prisma.InputJsonValue,
          status: WebhookDeliveryStatus.QUEUED,
        },
      });
      await this.redis.queues[QUEUE_NAMES.WEBHOOKS].add(
        eventType,
        { deliveryId: delivery.id },
        { jobId: delivery.id, attempts: 5, backoff: { type: 'exponential', delay: 3000 } },
      );
    }
    return endpoints.length;
  }

  async deliverWebhookJob(deliveryId: string): Promise<void> {
    const delivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });
    if (!delivery || !delivery.endpoint.isActive) return;

    const timestamp = String(Math.floor(Date.now() / 1000));
    const rawBody = JSON.stringify({
      id: delivery.id,
      type: delivery.eventType,
      createdAt: delivery.createdAt.toISOString(),
      data: delivery.payloadJson,
    });
    const signature = this.signPayload(delivery.endpoint.signingSecret, timestamp, rawBody);

    try {
      const res = await fetch(delivery.endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-MERP-Event': delivery.eventType,
          'X-MERP-Timestamp': timestamp,
          'X-MERP-Signature': `sha256=${signature}`,
        },
        body: rawBody,
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        throw new Error(`Webhook responded with HTTP ${res.status}`);
      }

      await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: WebhookDeliveryStatus.DELIVERED,
          httpStatus: res.status,
          attemptCount: { increment: 1 },
          errorMessage: null,
          deliveredAt: new Date(),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Webhook delivery failed (${delivery.id}): ${msg}`);
      await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: WebhookDeliveryStatus.FAILED,
          attemptCount: { increment: 1 },
          errorMessage: msg,
        },
      });
      throw err;
    }
  }
}
