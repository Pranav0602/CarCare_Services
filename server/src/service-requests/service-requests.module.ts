import { Module } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { RedisModule } from '../infra/redis/redis.module';
import { QueuesModule } from '../infra/queues/queues.module';
import { SocketsModule } from '../infra/sockets/sockets.module';
import { ServiceRequestsService } from './service-requests.service';
import { ServiceRequestsController } from './service-requests.controller';

@Module({
  imports: [DatabaseModule, RedisModule, QueuesModule, SocketsModule],
  controllers: [ServiceRequestsController],
  providers: [ServiceRequestsService],
  exports: [ServiceRequestsService],
})
export class ServiceRequestsModule {}
