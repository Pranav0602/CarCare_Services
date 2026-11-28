import { RedisClientType } from 'redis';

/**
 * Interface for Redis operations used by the app (OTP, refresh tokens,
 * rate limiting, push tokens). Implemented by:
 *  - NodeRedisAdapter (local redis via node-redis, self-hosted/Upstash-via-socket)
 *  - UpstashAdapter (Upstash Redis via its REST API)
 */
export const REDIS_ADAPTER_TOKEN = 'REDIS_ADAPTER';

export interface RedisAdapter {
  get(key: string): Promise<string | null>;
  setEx(key: string, value: string, ttlSeconds: number): Promise<string | null>;
  setNx(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  del(key: string): Promise<number>;
  delAll(keys: string[]): Promise<number>;
  sadd(key: string, member: string): Promise<number>;
  smembers(key: string): Promise<string[]>;
  srem(key: string, member: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
}

export class NodeRedisAdapter implements RedisAdapter {
  constructor(private readonly client: RedisClientType) {}

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async setEx(key: string, value: string, ttlSeconds: number): Promise<string | null> {
    return this.client.set(key, value, { EX: Math.max(1, Math.floor(ttlSeconds)) });
  }

  async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const res = await this.client.set(key, value, { NX: true, EX: Math.max(1, Math.floor(ttlSeconds)) });
    return res === 'OK';
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  async delAll(keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    const results = await Promise.all(keys.map((key) => this.client.del(key)));
    return results.reduce((sum, n) => sum + n, 0);
  }

  async sadd(key: string, member: string): Promise<number> {
    return this.client.sAdd(key, member);
  }

  async smembers(key: string): Promise<string[]> {
    return this.client.sMembers(key);
  }

  async srem(key: string, member: string): Promise<number> {
    return this.client.sRem(key, member);
  }

  async incr(key: string): Promise<number> {
    return this.client.incr(key);
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.client.expire(key, seconds);
  }
}

/**
 * Upstash Redis adapter over the REST API (https://upstash.com/docs/redis/sdks/rest/quickstart).
 *
 * Endpoint: POST {UPSTASH_REDIS_REST_URL}
 * Headers:  Content-Type: application/json, Authorization: Bearer {UPSTASH_REDIS_REST_TOKEN}
 * Body:     ["CMD", "arg1", ...]  (bare JSON array of the Redis command)
 * Response: { "result": <value> } or { "error": "<message>" }
 */
export class UpstashAdapter implements RedisAdapter {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private async cmd(args: unknown[]): Promise<unknown> {
    const res = await fetch(this.baseUrl.replace(/\/$/, ''), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify(args),
    });
    const data = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok || data.error) {
      throw new Error(`Upstash command failed (${res.status}): ${data.error ?? 'unknown error'}`);
    }
    return data.result ?? null;
  }

  async get(key: string): Promise<string | null> {
    return (await this.cmd(['GET', key])) as string | null;
  }

  async setEx(key: string, value: string, ttlSeconds: number): Promise<string | null> {
    return (await this.cmd(['SET', key, value, 'EX', Math.max(1, Math.floor(ttlSeconds))])) as string | null;
  }

  async setNx(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const res = (await this.cmd(['SET', key, value, 'NX', 'EX', Math.max(1, Math.floor(ttlSeconds))])) as string | null;
    return res === 'OK';
  }

  async del(key: string): Promise<number> {
    return (await this.cmd(['DEL', key])) as number;
  }

  async delAll(keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    return (await this.cmd(['DEL', ...keys])) as number;
  }

  async sadd(key: string, member: string): Promise<number> {
    return (await this.cmd(['SADD', key, member])) as number;
  }

  async smembers(key: string): Promise<string[]> {
    return (await this.cmd(['SMEMBERS', key])) as string[];
  }

  async srem(key: string, member: string): Promise<number> {
    return (await this.cmd(['SREM', key, member])) as number;
  }

  async incr(key: string): Promise<number> {
    return (await this.cmd(['INCR', key])) as number;
  }

  async expire(key: string, seconds: number): Promise<void> {
    await this.cmd(['EXPIRE', key, Math.max(1, Math.floor(seconds))]);
  }
}
