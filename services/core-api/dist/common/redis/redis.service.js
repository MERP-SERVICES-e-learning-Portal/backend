"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisService = exports.QUEUE_NAMES = void 0;
const common_1 = require("@nestjs/common");
const bullmq_1 = require("bullmq");
const ioredis_1 = __importDefault(require("ioredis"));
exports.QUEUE_NAMES = {
    AUTOMATION: 'lms-automation',
    MEDIA: 'lms-media-pipeline',
    CERTIFICATES: 'lms-certificates',
    MAIL: 'lms-mail',
    WEBHOOKS: 'lms-webhooks',
    DEAD_LETTER: 'lms-dead-letter',
};
let RedisService = class RedisService {
    client;
    queues;
    constructor() {
        const host = process.env.REDIS_HOST || 'localhost';
        const port = Number(process.env.REDIS_PORT || 6379);
        const password = process.env.REDIS_PASSWORD || undefined;
        this.client = new ioredis_1.default({
            host,
            port,
            password,
            maxRetriesPerRequest: null,
            enableReadyCheck: true,
        });
        const connection = { host, port, password };
        const defaultJobOptions = {
            attempts: 5,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: 500,
            removeOnFail: false,
        };
        this.queues = {
            [exports.QUEUE_NAMES.AUTOMATION]: new bullmq_1.Queue(exports.QUEUE_NAMES.AUTOMATION, { connection, defaultJobOptions }),
            [exports.QUEUE_NAMES.MEDIA]: new bullmq_1.Queue(exports.QUEUE_NAMES.MEDIA, { connection, defaultJobOptions }),
            [exports.QUEUE_NAMES.CERTIFICATES]: new bullmq_1.Queue(exports.QUEUE_NAMES.CERTIFICATES, { connection, defaultJobOptions }),
            [exports.QUEUE_NAMES.MAIL]: new bullmq_1.Queue(exports.QUEUE_NAMES.MAIL, { connection, defaultJobOptions }),
            [exports.QUEUE_NAMES.WEBHOOKS]: new bullmq_1.Queue(exports.QUEUE_NAMES.WEBHOOKS, { connection, defaultJobOptions }),
            [exports.QUEUE_NAMES.DEAD_LETTER]: new bullmq_1.Queue(exports.QUEUE_NAMES.DEAD_LETTER, { connection }),
        };
    }
    async isHealthy() {
        try {
            const pong = await this.client.ping();
            return pong === 'PONG';
        }
        catch {
            return false;
        }
    }
    async checkRateLimit(key, limit, windowSeconds) {
        const redisKey = `ratelimit:${key}`;
        const count = await this.client.incr(redisKey);
        if (count === 1) {
            await this.client.expire(redisKey, windowSeconds);
        }
        return count <= limit;
    }
    async revokeToken(jti, ttlSeconds) {
        await this.client.set(`revoked:jti:${jti}`, '1', 'EX', Math.max(ttlSeconds, 1));
    }
    async isTokenRevoked(jti) {
        const exists = await this.client.get(`revoked:jti:${jti}`);
        return exists === '1';
    }
    async markUserSuspended(userId, ttlSeconds = 900) {
        await this.client.set(`revoked:user:${userId}`, '1', 'EX', Math.max(ttlSeconds, 1));
    }
    async isUserSuspended(userId) {
        const exists = await this.client.get(`revoked:user:${userId}`);
        return exists === '1';
    }
    async getOrSetJson(key, ttlSeconds, fetcher) {
        try {
            const cached = await this.client.get(key);
            if (cached)
                return JSON.parse(cached);
        }
        catch {
        }
        const fresh = await fetcher();
        try {
            await this.client.set(key, JSON.stringify(fresh), 'EX', ttlSeconds);
        }
        catch {
        }
        return fresh;
    }
    async invalidatePrefix(prefix) {
        let cursor = '0';
        do {
            const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
            cursor = nextCursor;
            if (keys.length > 0) {
                await this.client.del(...keys);
            }
        } while (cursor !== '0');
    }
    async onModuleDestroy() {
        await Promise.all(Object.values(this.queues).map((q) => q.close()));
        await this.client.quit();
    }
};
exports.RedisService = RedisService;
exports.RedisService = RedisService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [])
], RedisService);
//# sourceMappingURL=redis.service.js.map