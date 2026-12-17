import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

@Injectable()
export class RequestLoggerInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const req = context.switchToHttp().getRequest<
      Request & { user?: { sub?: string; organizationId?: string } }
    >();
    const res = context.switchToHttp().getResponse<Response>();
    const incomingId = req.headers['x-request-id'];
    const requestId =
      (Array.isArray(incomingId) ? incomingId[0] : incomingId)?.trim() || randomUUID();

    res.setHeader('X-Request-Id', requestId);
    const start = Date.now();

    return next.handle().pipe(
      tap({
        next: () => this.emit(req, res.statusCode, requestId, Date.now() - start),
        error: (err: { status?: number }) =>
          this.emit(req, err?.status || 500, requestId, Date.now() - start),
      }),
    );
  }

  private emit(
    req: Request & { user?: { sub?: string; organizationId?: string } },
    statusCode: number,
    requestId: string,
    durationMs: number,
  ) {
    if (req.path === '/api/v1/health/live') return;
    const payload = {
      requestId,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode,
      durationMs,
      userId: req.user?.sub ?? null,
      organizationId: req.user?.organizationId ?? null,
    };
    if (process.env.NODE_ENV === 'production') {
      this.logger.log(JSON.stringify(payload));
    } else {
      this.logger.log(`${payload.method} ${payload.path} ${payload.statusCode} ${durationMs}ms [${requestId.slice(0, 8)}]`);
    }
  }
}
