import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

export const QUEUE_NAMES = {
  AUTOMATION: 'lms-automation',
  MEDIA: 'lms-media-pipeline',
  CERTIFICATES: 'lms-certificates',
  MAIL: 'lms-mail',
  WEBHOOKS: 'lms-webhooks',
  DEAD_LETTER: 'lms-dead-letter',
} as const;

@Injectable()
export class RedisService implements OnModuleDestroy {
  public readonly client: Redis;
  public readonly queues: Record<string, Queue>;

  constructor() {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = Number(process.env.REDIS_PORT || 6379);
    const password = process.env.REDIS_PASSWORD || undefined;

    this.client = new Redis({
      host,
      port,
      password,
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });

    const connection = { host, port, password };
    const defaultJobOptions = {
      attempts: 5,
      backoff: { type: 'exponential' as const, delay: 2000 },
      removeOnComplete: 500,
      removeOnFail: false,
    };

    this.queues = {
      [QUEUE_NAMES.AUTOMATION]: new Queue(QUEUE_NAMES.AUTOMATION, { connection, defaultJobOptions }),
      [QUEUE_NAMES.MEDIA]: new Queue(QUEUE_NAMES.MEDIA, { connection, defaultJobOptions }),
      [QUEUE_NAMES.CERTIFICATES]: new Queue(QUEUE_NAMES.CERTIFICATES, { connection, defaultJobOptions }),
      [QUEUE_NAMES.MAIL]: new Queue(QUEUE_NAMES.MAIL, { connection, defaultJobOptions }),
      [QUEUE_NAMES.WEBHOOKS]: new Queue(QUEUE_NAMES.WEBHOOKS, { connection, defaultJobOptions }),
      [QUEUE_NAMES.DEAD_LETTER]: new Queue(QUEUE_NAMES.DEAD_LETTER, { connection }),
    };
  }

  async isHealthy(): Promise<boolean> {
    try {
      const pong = await this.client.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  /** Sliding-window rate limit check in Redis. Returns true if allowed. */
  async checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
    const redisKey = `ratelimit:${key}`;
    const count = await this.client.incr(redisKey);
    if (count === 1) {
      await this.client.expire(redisKey, windowSeconds);
    }
    return count <= limit;
  }

  /** Revoke a JWT token ID (jti) until its expiration. */
  async revokeToken(jti: string, ttlSeconds: number): Promise<void> {
    await this.client.set(`revoked:jti:${jti}`, '1', 'EX', Math.max(ttlSeconds, 1));
  }

  async isTokenRevoked(jti: string): Promise<boolean> {
    const exists = await this.client.get(`revoked:jti:${jti}`);
    return exists === '1';
  }

  /** Instantly invalidates all active access tokens for a suspended user for 15 minutes. */
  async markUserSuspended(userId: string, ttlSeconds = 900): Promise<void> {
    await this.client.set(`revoked:user:${userId}`, '1', 'EX', Math.max(ttlSeconds, 1));
  }

  async isUserSuspended(userId: string): Promise<boolean> {
    const exists = await this.client.get(`revoked:user:${userId}`);
    return exists === '1';
  }

  /** Read-through JSON cache in Redis with TTL. */
  async getOrSetJson<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>,
  ): Promise<T> {
    try {
      const cached = await this.client.get(key);
      if (cached) return JSON.parse(cached) as T;
    } catch {
      // Fallback to source if Redis cache read fails
    }

    const fresh = await fetcher();
    try {
      await this.client.set(key, JSON.stringify(fresh), 'EX', ttlSeconds);
    } catch {
      // Non-fatal cache write error
    }
    return fresh;
  }

  /** Non-blocking SCAN-based cache invalidation by prefix. */
  async invalidatePrefix(prefix: string): Promise<void> {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } while (cursor !== '0');
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(Object.values(this.queues).map((q) => q.close()));
    await this.client.quit();
  }
}
