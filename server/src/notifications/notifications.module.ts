import { Module, Global } from '@nestjs/common';
import { PushNotificationService } from '../infra/queues/push-notification.service';

@Global()
@Module({
  providers: [PushNotificationService],
  exports: [PushNotificationService],
})
export class NotificationsModule {}
