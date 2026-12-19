import { Injectable, Logger, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { QueueService, QUEUE_SERVICE_REQUEST_EXPIRY, ServiceRequestExpiryJobData } from './queue.service';
import { createWorker, formatQueueError, queueConnection } from './worker';
import { serviceRequests, serviceTrackingLogs } from '../database/schema';
import { and, eq, inArray, lt } from 'drizzle-orm';

@Injectable()
export class ServiceRequestExpiryProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(ServiceRequestExpiryProcessor.name);
  private expireWorker!: Worker;
  private sweepWorker!: Worker;

  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly queues: QueueService,
  ) {}

  onModuleInit() {
    const connection = queueConnection(this.config.get('REDIS_URL', 'redis://localhost:6379'));

    this.expireWorker = createWorker<ServiceRequestExpiryJobData>(
      QUEUE_SERVICE_REQUEST_EXPIRY,
      async (job) => this.processExpiry(job),
      { connection },
    );
    this.sweepWorker = createWorker<void>(QUEUE_SERVICE_REQUEST_EXPIRY, async () => this.processSweep(), { connection });

    this.expireWorker.on('error', (err: Error) => this.logger.error(`expire: ${formatQueueError(err)}`));
    this.sweepWorker.on('error', (err: Error) => this.logger.error(`sweep: ${formatQueueError(err)}`));
    this.logger.log(`ServiceRequestExpiryProcessor listening on '${QUEUE_SERVICE_REQUEST_EXPIRY}'`);
  }

  async onApplicationShutdown() {
    await this.expireWorker?.close();
    await this.sweepWorker?.close();
  }

  private async processExpiry(job: Job<ServiceRequestExpiryJobData>) {
    const { requestId } = job.data ?? {};
    if (!requestId) return;
    const updated = await this.db.db
      .update(serviceRequests)
      .set({ status: 'CANCELLED' })
      .where(and(eq(serviceRequests.id, requestId), inArray(serviceRequests.status, ['PENDING', 'QUOTED'])));
    const rowCount = (updated as unknown as { rowCount?: number }).rowCount;
    if (!rowCount) {
      this.logger.log(`expire: request ${requestId} already terminal — skipping`);
      return;
    }
    await this.db.db.insert(serviceTrackingLogs).values({
      serviceRequestId: requestId,
      stageName: 'CANCELLED',
      remarks: 'Request expired: no quote accepted within the allowed window.',
    });
    this.logger.log(`expire: cancelled request ${requestId}`);
  }

  private async processSweep() {
    const expiryMinutes = Number(this.config.get('SERVICE_REQUEST_EXPIRY_MINUTES', '30'));
    const minAgeSeconds = expiryMinutes * 60;
    const olderThan = new Date(Date.now() - minAgeSeconds * 1000);
    const pending = await this.db.db
      .select({ id: serviceRequests.id })
      .from(serviceRequests)
      .where(and(eq(serviceRequests.status, 'PENDING'), lt(serviceRequests.createdAt, olderThan)));
    for (const row of pending) {
      await this.queues.enqueueServiceRequestExpiry(row.id, expiryMinutes);
    }
    if (pending.length) this.logger.log(`sweep: re-enqueued ${pending.length} expired request(s)`);
  }
}
