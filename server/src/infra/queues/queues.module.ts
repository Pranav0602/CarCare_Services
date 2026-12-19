import { Module, Global } from '@nestjs/common';
import { QueueService } from './queue.service';
import { TwilioClientService } from './twilio-client.service';
import { SmsProcessor } from './sms.processor';
import { ServiceRequestExpiryProcessor } from './service-request-expiry.processor';

@Global()
@Module({
  // ServiceRequestExpiryProcessor consumes the repeatable sweep job that
  // QueueService schedules on bootstrap; without registering it the sweep
  // was enqueued but never processed.
  providers: [QueueService, TwilioClientService, SmsProcessor, ServiceRequestExpiryProcessor],
  exports: [QueueService, TwilioClientService],
})
export class QueuesModule {}
