import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, of, tap } from 'rxjs';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly redis: RedisService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest();
    const method = (req.method || '').toUpperCase();
    if (method !== 'POST' && method !== 'PATCH') {
      return next.handle();
    }

    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    if (!idempotencyKey || idempotencyKey.length > 128) {
      return next.handle();
    }

    const actor = req.user?.sub || req.ip || 'anon';
    const cacheKey = `idempotency:${actor}:${method}:${req.url}:${idempotencyKey}`;

    const existing = await this.redis.client.get(cacheKey);
    if (existing === '__IN_FLIGHT__') {
      throw new ConflictException('Duplicate request is currently in flight.');
    }
    if (existing) {
      return of(JSON.parse(existing));
    }

    await this.redis.client.set(cacheKey, '__IN_FLIGHT__', 'EX', 60);

    return next.handle().pipe(
      tap({
        next: (body) => {
          this.redis.client
            .set(cacheKey, JSON.stringify(body ?? null), 'EX', 86400)
            .catch(() => undefined);
        },
        error: () => {
          this.redis.client.del(cacheKey).catch(() => undefined);
        },
      }),
    );
  }
}
