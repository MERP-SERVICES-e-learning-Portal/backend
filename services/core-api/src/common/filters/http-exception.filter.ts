import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    const requestId = (req.headers['x-request-id'] as string) || randomUUID();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;
    const rawMessage =
      typeof exceptionResponse === 'object' && exceptionResponse !== null && 'message' in exceptionResponse
        ? (exceptionResponse as { message: unknown }).message
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';

    if (status >= 500) {
      this.logger.error(`[${requestId}] ${req.method} ${req.url} -> ${status}: ${String(rawMessage)}`);
    }

    const isProd = process.env.NODE_ENV === 'production';
    const message =
      status >= 500 && isProd && !(exception instanceof HttpException)
        ? 'Internal server error'
        : rawMessage;

    res.setHeader('x-request-id', requestId);
    res.status(status).json({
      statusCode: status,
      requestId,
      path: req.url,
      timestamp: new Date().toISOString(),
      message,
    });
  }
}
