import { Injectable } from '@nestjs/common';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class PresenceService {
  private readonly WINDOW_MS = 120_000;

  constructor(private readonly redis: RedisService) {}

  async heartbeat(organizationId: string, userId: string, courseId?: string): Promise<void> {
    const key = `presence:org:${organizationId}`;
    const member = courseId ? `${userId}:${courseId}` : userId;
    const now = Date.now();
    await this.redis.client
      .multi()
      .zadd(key, now, member)
      .zremrangebyscore(key, 0, now - this.WINDOW_MS)
      .expire(key, 180)
      .exec();
  }

  async getLivePresence(organizationId: string) {
    const key = `presence:org:${organizationId}`;
    const cutoff = Date.now() - this.WINDOW_MS;
    await this.redis.client.zremrangebyscore(key, 0, cutoff);
    const members = await this.redis.client.zrangebyscore(key, cutoff, '+inf');
    const uniqueUsers = new Set(members.map((m) => m.split(':')[0]));
    return {
      onlineCount: uniqueUsers.size,
      activeSessions: members.length,
    };
  }
}
