import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { RedisService } from '../../infra/redis/redis.service';
import { RATE_LIMIT_KEY, RateLimitConfig } from '../decorators/rate-limit.decorator';
import { AuthService, JwtPayload } from '../../auth/auth.service';

/**
 * Redis-backed rate limiter (replaces @nestjs/throttle, which is not published on npm).
 * Buckets are keyed by `rl:<config.key>:<subject>` where subject is the user id when
 * `scopeByUser` is set and the client IP otherwise.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.get<RateLimitConfig>(RATE_LIMIT_KEY, context.getHandler());
    if (!config) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const subject = config.scopeByUser && request.user?.sub ? `user:${request.user.sub}` : `ip:${this.clientIp(request)}`;
    const key = `rl:${config.key}:${subject}`;

    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, config.ttlSeconds);
    }

    if (count > config.limit) {
      throw new HttpException(`Rate limit exceeded for ${config.key}`, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }

  private clientIp(request: Request): string {
    const raw = request.headers?.['x-forwarded-for'];
    const first = Array.isArray(raw) ? raw[0] : raw;
    if (first) return first.split(',')[0].trim();
    return request.ip ?? request.socket?.remoteAddress ?? 'unknown';
  }
}

