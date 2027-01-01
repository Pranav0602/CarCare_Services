import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ExpressAdapter } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { RateLimitGuard } from './common/guards/rate-limit.guard';

/**
 * Socket.IO adapter backed by Redis pub/sub so rooms/events work across
 * multiple server instances. Enabled only with a socket-capable Redis
 * (REDIS_URL set and the REST-only Upstash adapter not selected); failures
 * to connect fall back to the default in-process adapter.
 */
class RedisIoAdapter extends IoAdapter {
  constructor(app: any, private readonly redisUrl: string) {
    super(app);
  }

  createIOServer(port: number, options?: any): any {
    const server = super.createIOServer(port, options);
    try {
      const pub = createClient({ url: this.redisUrl });
      const sub = pub.duplicate();
      pub.on('error', () => undefined);
      sub.on('error', () => undefined);
      void pub
        .connect()
        .then(() => sub.connect())
        .then(() => server.adapter(createAdapter(pub, sub)))
        .catch(() => undefined);
    } catch {
      /* in-process adapter remains active */
    }
    return server;
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, new ExpressAdapter(), { logger: ['error', 'warn', 'log', 'debug'] });
  const redisUrl = process.env.REDIS_URL;
  const upstashRest = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
  app.useWebSocketAdapter(redisUrl && !upstashRest ? new RedisIoAdapter(app, redisUrl) : new IoAdapter(app));
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalGuards(app.get(RateLimitGuard));

  const port = Number(process.env.PORT ?? 3000);
  const listenPromise = app.listen(port);
  listenPromise
    .then(() => console.log(`[server] listening on port ${port}`))
    .catch((err: unknown) => console.log('[server] listen error:', (err as Error)?.message || err));

  await listenPromise;
}

bootstrap().catch((err) => {
  console.error('Fatal error during bootstrap:', err);
  process.exit(1);
});
