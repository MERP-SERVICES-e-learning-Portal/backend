import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    const [pgOk, redisOk] = await Promise.all([
      this.prisma.isHealthy(),
      this.redis.isHealthy(),
    ]);
    if (!pgOk || !redisOk) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        postgres: pgOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
      });
    }
    return { status: 'ready', postgres: 'up', redis: 'up' };
  }
}
