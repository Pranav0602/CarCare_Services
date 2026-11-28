import { Module, Inject, OnApplicationBootstrap, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';
import { RedisService } from './redis.service';
import { NodeRedisAdapter, RedisAdapter, UpstashAdapter, REDIS_ADAPTER_TOKEN } from './redis.adapter';

export const REDIS_TOKEN = 'REDIS_CLIENT';

@Global()
@Module({
  providers: [
    RedisService,
    {
      provide: REDIS_TOKEN,
      useFactory: (config: ConfigService): RedisClientType => {
        const client = createClient({ url: config.get('REDIS_URL', 'redis://localhost:6379') });
        client.on('error', (err) => console.error('[redis] connection error', err.message));
        return client;
      },
      inject: [ConfigService],
    },
    {
      provide: REDIS_ADAPTER_TOKEN,
      useFactory: (config: ConfigService, client: RedisClientType): RedisAdapter => {
        const url = config.get('UPSTASH_REDIS_REST_URL');
        const token = config.get('UPSTASH_REDIS_REST_TOKEN');
        if (url && token) {
          console.log('[redis] Upstash REST mode active for RedisService');
          return new UpstashAdapter(url, token);
        }
        return new NodeRedisAdapter(client);
      },
      inject: [ConfigService, REDIS_TOKEN],
    },
  ],
  exports: [RedisService, REDIS_TOKEN],
})
export class RedisModule implements OnApplicationBootstrap {
  constructor(
    @Inject(REDIS_TOKEN) private readonly client: RedisClientType,
    @Inject(REDIS_ADAPTER_TOKEN) private readonly adapter: RedisAdapter,
  ) {}

  async onApplicationBootstrap() {
    if (this.adapter instanceof NodeRedisAdapter) {
      await this.client.connect();
    }
  }
}
