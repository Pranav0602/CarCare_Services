import { Worker, WorkerOptions, Job } from 'bullmq';

/**
 * ioredis connection errors often arrive with an empty `message` (the useful
 * parts sit on `code`/`syscall`/`address`/`port`), which made log lines like
 * `ERROR [SmsProcessor] SmsProcessor:` useless. Render a readable one-liner.
 */
export function formatQueueError(err: unknown): string {
  if (!err) return 'unknown error';
  const e = err as Error & { code?: string; syscall?: string; address?: string; port?: number; cause?: unknown };
  const parts = [e.message, e.code, e.syscall, e.address && e.port ? `${e.address}:${e.port}` : undefined]
    .filter(Boolean)
    .map(String);
  const text = parts.join(' ').trim();
  if (text) return text;
  const cause = e.cause ? formatQueueError(e.cause) : '';
  return cause || `${err}` || e.name || 'unknown error';
}

export function queueConnection(redisUrl: string) {
  const u = new URL(redisUrl);
  const options: Record<string, string | number> = {
    host: u.hostname,
    port: Number(u.port || 6379),
  };
  if (u.username) options.username = decodeURIComponent(u.username);
  if (u.password) options.password = decodeURIComponent(u.password);
  return options;
}

/**
 * Creates a BullMQ worker. Processors assign it in onModuleInit (after config injection).
 */
export function createWorker<T = any>(
  queueName: string,
  handler: (job: Job<T>) => Promise<unknown> | unknown,
  options?: WorkerOptions,
): Worker {
  return new Worker(queueName, handler as any, options);
}
