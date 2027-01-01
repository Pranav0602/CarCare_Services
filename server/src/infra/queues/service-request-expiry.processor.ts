import { Injectable, Logger, OnModuleInit, OnApplicationShutdown } from '@nestjs/common';
import { Job, Worker } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { QueueService, QUEUE_SERVICE_REQUEST_EXPIRY, ServiceRequestExpiryJobData } from './queue.service';
import { createWorker, formatQueueError, queueConnection } from './worker';
import { platformSettings, serviceRequests, serviceTrackingLogs, garages as garagesTable } from '../database/schema';
import { ServiceStatusGateway } from '../sockets/service-status.gateway';
import { PushNotificationService } from './push-notification.service';
import { and, eq, inArray, lt } from 'drizzle-orm';

@Injectable()
export class ServiceRequestExpiryProcessor implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(ServiceRequestExpiryProcessor.name);
  private worker!: Worker;

  constructor(
    private readonly db: DatabaseService,
    private readonly config: ConfigService,
    private readonly queues: QueueService,
    private readonly gateway: ServiceStatusGateway,
    private readonly push: PushNotificationService,
  ) {}

  onModuleInit() {
    const connection = queueConnection(this.config.get('REDIS_URL', 'redis://localhost:6379'));

    // Single worker dispatching on job.name. (Previously two workers shared
    // the queue as competing consumers, so 'expire' jobs could land on the
    // sweep worker and silently no-op, and vice versa.)
    this.worker = createWorker<ServiceRequestExpiryJobData>(
      QUEUE_SERVICE_REQUEST_EXPIRY,
      async (job) => {
        if (job.name === 'sweep') return this.processSweep();
        return this.processExpiry(job);
      },
      { connection },
    );

    this.worker.on('error', (err: Error) => this.logger.error(`expiry: ${formatQueueError(err)}`));
    this.logger.log(`ServiceRequestExpiryProcessor listening on '${QUEUE_SERVICE_REQUEST_EXPIRY}'`);
  }

  async onApplicationShutdown() {
    await this.worker?.close();
  }

  /** Expiry window: platform_settings (admin-editable) wins, env is fallback. */
  private async resolveExpiryMinutes(): Promise<number> {
    try {
      const [row] = await this.db.db.select().from(platformSettings).where(eq(platformSettings.key, 'request_expiry_minutes')).limit(1);
      const fromDb = Number(row?.value);
      if (Number.isFinite(fromDb) && fromDb > 0) return fromDb;
    } catch {
      /* settings table unavailable — fall through to env */
    }
    return Math.max(1, Number(this.config.get('SERVICE_REQUEST_EXPIRY_MINUTES', '30')) || 30);
  }

  private async processExpiry(job: Job<ServiceRequestExpiryJobData>) {
    const { requestId } = job.data ?? {};
    if (!requestId) return;
    await this.expireRequest(requestId);
  }

  /** Cancel a PENDING/QUOTED request if it is still in an expirable state. Returns true when cancelled. */
  private async expireRequest(requestId: string): Promise<boolean> {
    const [before] = await this.db.db.select().from(serviceRequests).where(eq(serviceRequests.id, requestId)).limit(1);
    const updated = await this.db.db
      .update(serviceRequests)
      .set({ status: 'CANCELLED', cancelledByRole: 'SYSTEM', cancellationReason: 'Request expired: no quote accepted within the allowed window.' })
      .where(and(eq(serviceRequests.id, requestId), inArray(serviceRequests.status, ['PENDING', 'QUOTED'])));
    const rowCount = (updated as unknown as { rowCount?: number }).rowCount;
    if (!rowCount) {
      this.logger.log(`expire: request ${requestId} already terminal — skipping`);
      return false;
    }
    await this.db.db.insert(serviceTrackingLogs).values({
      serviceRequestId: requestId,
      stageName: 'CANCELLED',
      remarks: 'Request expired: no quote accepted within the allowed window.',
      actorRole: 'SYSTEM',
    });
    if (before) {
      this.gateway.emitServiceStatus(before.customerId, { requestId, status: 'CANCELLED', stage: 'CANCELLED', garageId: before.garageId });
      this.gateway.emitGarageStatus(before.garageId, { requestId, status: 'CANCELLED', stage: 'CANCELLED' });
      await this.push.sendToUser(before.customerId, 'Request expired', 'Your service request expired without a quote and was cancelled.').catch(() => undefined);
      try {
        const [garage] = await this.db.db.select({ ownerId: garagesTable.ownerId }).from(garagesTable).where(eq(garagesTable.id, before.garageId)).limit(1);
        if (garage?.ownerId) await this.push.sendToUser(garage.ownerId, 'Request expired', 'A service request expired and was cancelled.').catch(() => undefined);
      } catch { /* owner lookup is best-effort */ }
    }
    this.logger.log(`expire: cancelled request ${requestId}`);
    return true;
  }

  private async processSweep() {
    const expiryMinutes = await this.resolveExpiryMinutes();
    const olderThan = new Date(Date.now() - expiryMinutes * 60 * 1000);
    // Cover QUOTED too (previously only PENDING was swept, so a lost delayed
    // job stranded QUOTED requests forever). Cancel directly instead of
    // re-enqueueing with a fresh full delay (~2x window bug).
    const stale = await this.db.db
      .select({ id: serviceRequests.id })
      .from(serviceRequests)
      .where(and(inArray(serviceRequests.status, ['PENDING', 'QUOTED']), lt(serviceRequests.createdAt, olderThan)));
    let cancelled = 0;
    for (const row of stale) {
      if (await this.expireRequest(row.id)) cancelled += 1;
    }
    if (cancelled) this.logger.log(`sweep: cancelled ${cancelled} expired request(s)`);
  }
}
