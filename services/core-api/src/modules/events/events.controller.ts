import { Controller, MessageEvent, Req, Sse, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import Redis from 'ioredis';
import { Observable } from 'rxjs';
import { AuthUser, JwtAuthGuard } from '../../common/guards/auth.guard';

@ApiTags('Real-Time Events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('events')
export class EventsController {
  @Sse('stream')
  stream(@Req() req: { user: AuthUser }): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const sub = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || undefined,
      });

      const channel = `lms:events:org:${req.user.organizationId}`;
      sub.subscribe(channel).catch(() => undefined);

      sub.on('message', (_chan, message) => {
        subscriber.next({ data: message });
      });

      return () => {
        sub.unsubscribe(channel).catch(() => undefined);
        sub.quit().catch(() => undefined);
      };
    });
  }
}
