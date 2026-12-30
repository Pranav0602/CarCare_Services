import { Module, Global } from '@nestjs/common';
import { PushNotificationService } from '../infra/queues/push-notification.service';
import { NotificationsController } from './notifications.controller';
import { CustomersModule } from '../customers/customers.module';

@Global()
@Module({
  imports: [CustomersModule],
  controllers: [NotificationsController],
  providers: [PushNotificationService],
  exports: [PushNotificationService],
})
export class NotificationsModule {}
