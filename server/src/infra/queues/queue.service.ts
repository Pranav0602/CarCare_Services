import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { formatQueueError, queueConnection } from './worker';

export const QUEUE_SMS = 'car-care-sms';
export const QUEUE_PUSH_NOTIFICATIONS = 'car-care-push-notifications';
export const QUEUE_SERVICE_REQUEST_EXPIRY = 'car-care-service-request-expiry';

export interface SmsJobData {
  to: string;
  message: string;
}

export interface PushNotificationJobData {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface ServiceRequestExpiryJobData {
  requestId: string;
}

export interface ServiceRequestSweepJobData {
  at: string;
}

@Injectable()
export class QueueService implements OnApplicationBootstrap {
  public readonly sms: Queue;
  public readonly pushNotifications: Queue;
  public readonly serviceRequestExpiry: Queue;

  constructor(private readonly config: ConfigService) {
    const connection = queueConnection(config.get('REDIS_URL', 'redis://localhost:6379'));
    this.sms = new Queue(QUEUE_SMS, { connection });
    this.pushNotifications = new Queue(QUEUE_PUSH_NOTIFICATIONS, { connection });
    this.serviceRequestExpiry = new Queue(QUEUE_SERVICE_REQUEST_EXPIRY, { connection });
    for (const q of [this.sms, this.pushNotifications, this.serviceRequestExpiry]) {
      q.on('error', (err) => console.error(`[bullmq:${q.name}]`, formatQueueError(err)));
    }
  }

  async enqueueSms(to: string, message: string): Promise<string> {
    const job = await this.sms.add('send-otp', { to, message } as SmsJobData, { removeOnComplete: true, removeOnFail: true });
    return job.id ?? '';
  }

  async enqueuePushNotification(userId: string, title: string, body: string, data?: Record<string, unknown>): Promise<string> {
    const job = await this.pushNotifications.add('send', { userId, title, body, data } as PushNotificationJobData, {
      removeOnComplete: true,
      removeOnFail: true,
    });
    return job.id ?? '';
  }

  async enqueueServiceRequestExpiry(requestId: string, delayMinutes: number): Promise<string> {
    // Fail-open: when Redis/BullMQ is unreachable the add() call can hang
    // indefinitely (ioredis retries forever), which would stall request
    // creation. Bound it; the expiry sweep (once Redis is back) still
    // cancels stale PENDING/QUOTED requests, so a dropped enqueue degrades
    // to delayed expiry instead of a hung request.
    const timeoutMs = Number(this.config.get('EXPIRY_ENQUEUE_TIMEOUT_MS', '3000'));
    try {
      const job = await withTimeout(
        this.serviceRequestExpiry.add('expire', { requestId } as ServiceRequestExpiryJobData, {
          delay: Math.max(1, Math.round(delayMinutes * 60 * 1000)),
          removeOnComplete: true,
          removeOnFail: true,
        }),
        Math.max(100, timeoutMs),
      );
      return job.id ?? '';
    } catch {
      console.warn(`[queues] expiry enqueue timed out/failed for request ${requestId} — sweep will pick it up if Redis recovers`);
      return '';
    }
  }

  async addExpirySweepRepeatable(): Promise<void> {
    const interval = Number(this.config.get('EXPIRE_SWEEP_INTERVAL_MS', '600000'));
    await this.serviceRequestExpiry.add(
      'sweep',
      { at: new Date().toISOString() } as ServiceRequestSweepJobData,
      {
        repeat: { every: Math.max(1000, interval) },
        jobId: 'service-request-expiry-sweep',
      } as any,
    );
  }

  async close() {
    await Promise.all([this.sms.close(), this.pushNotifications.close(), this.serviceRequestExpiry.close()]);
  }

  async onApplicationBootstrap() {
    const timeoutMs = Number(this.config.get('REDIS_BOOTSTRAP_TIMEOUT_MS', '5000'));
    try {
      await withTimeout(this.addExpirySweepRepeatable(), timeoutMs);
    } catch (err) {
      // Redis/BullMQ unavailable (e.g. not started yet): keep the app up. Queue
      // features (SMS, push, expiry sweep) degrade until a Redis is reachable.
      console.warn(
        `[queues] BullMQ unavailable — starting without the expiry sweep repeatable job (${
          (err as Error)?.message || err
        })`,
      );
    }
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
