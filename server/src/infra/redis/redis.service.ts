import { Injectable, Inject } from '@nestjs/common';
import { RedisAdapter, REDIS_ADAPTER_TOKEN } from './redis.adapter';

/**
 * Typed wrapper over the active Redis adapter (node-redis on local Redis,
 * Upstash REST when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set).
 */
@Injectable()
export class RedisService {
  constructor(@Inject(REDIS_ADAPTER_TOKEN) private readonly adapter: RedisAdapter) {}

  async get(key: string): Promise<string | null> {
    return this.adapter.get(key);
  }

  async setEx(key: string, value: string, ttlSeconds: number): Promise<string | null> {
    return this.adapter.setEx(key, value, ttlSeconds);
  }

  async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    return this.adapter.setNx(key, value, ttlSeconds);
  }

  async del(key: string): Promise<number> {
    return this.adapter.del(key);
  }

  async delAll(keys: string[]): Promise<number> {
    return this.adapter.delAll(keys);
  }

  async sadd(key: string, member: string): Promise<number> {
    return this.adapter.sadd(key, member);
  }

  async smembers(key: string): Promise<string[]> {
    return this.adapter.smembers(key);
  }

  async srem(key: string, member: string): Promise<number> {
    return this.adapter.srem(key, member);
  }

  async incr(key: string): Promise<number> {
    return this.adapter.incr(key);
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    return this.adapter.expire(key, ttlSeconds);
  }
}
