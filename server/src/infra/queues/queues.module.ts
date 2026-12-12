import { Module, Global } from '@nestjs/common';
import { QueueService } from './queue.service';
import { TwilioClientService } from './twilio-client.service';
import { SmsProcessor } from './sms.processor';

@Global()
@Module({
  providers: [QueueService, TwilioClientService, SmsProcessor],
  exports: [QueueService, TwilioClientService],
})
export class QueuesModule {}
