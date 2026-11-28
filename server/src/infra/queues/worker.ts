import { Worker, WorkerOptions, Job } from 'bullmq';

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
