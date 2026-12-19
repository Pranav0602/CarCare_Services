import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import { TwilioClientService } from './twilio-client.service';
import { QUEUE_SMS, SmsJobData } from './queue.service';
import { createWorker, formatQueueError, queueConnection } from './worker';

@Injectable()
export class SmsProcessor {
  private readonly logger = new Logger(SmsProcessor.name);
  private worker!: Worker;

  constructor(
    private readonly config: ConfigService,
    private readonly twilio: TwilioClientService,
  ) {}

  onModuleInit() {
    this.worker = createWorker<SmsJobData>(
      QUEUE_SMS,
      async (job) => {
        try {
          await this.twilio.sendMessage(job.data.to, job.data.message);
          // TwilioClientService returns null (no throw) when unconfigured; don't retry infinitely.
        } catch (err) {
          // Genuine send failure: log; do NOT retry indefinitely.
          this.logger.error(`SMS failed for ${job.data.to}: ${(err as Error).message}`);
        }
      },
      { connection: queueConnection(this.config.get('REDIS_URL', 'redis://localhost:6379')) },
    );
    this.worker.on('error', (err: Error) => this.logger.error(`SmsProcessor: ${formatQueueError(err)}`));
    this.logger.log(`SmsProcessor listening on '${QUEUE_SMS}'`);
  }

  async onApplicationShutdown() {
    await this.worker?.close();
  }
}
