import { OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
export declare const QUEUE_NAMES: {
    readonly AUTOMATION: "lms-automation";
    readonly MEDIA: "lms-media-pipeline";
    readonly CERTIFICATES: "lms-certificates";
    readonly MAIL: "lms-mail";
    readonly WEBHOOKS: "lms-webhooks";
    readonly DEAD_LETTER: "lms-dead-letter";
};
export declare class RedisService implements OnModuleDestroy {
    readonly client: Redis;
    readonly queues: Record<string, Queue>;
    constructor();
    isHealthy(): Promise<boolean>;
    checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean>;
    revokeToken(jti: string, ttlSeconds: number): Promise<void>;
    isTokenRevoked(jti: string): Promise<boolean>;
    markUserSuspended(userId: string, ttlSeconds?: number): Promise<void>;
    isUserSuspended(userId: string): Promise<boolean>;
    getOrSetJson<T>(key: string, ttlSeconds: number, fetcher: () => Promise<T>): Promise<T>;
    invalidatePrefix(prefix: string): Promise<void>;
    onModuleDestroy(): Promise<void>;
}
