import { OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
export declare const QUEUE_NAMES: {
    readonly AUTOMATION: "lms-automation";
    readonly MEDIA: "lms-media-pipeline";
    readonly CERTIFICATES: "lms-certificates";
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
    onModuleDestroy(): Promise<void>;
}
