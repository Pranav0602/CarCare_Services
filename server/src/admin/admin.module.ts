import { Module } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { AuditModule } from '../common/audit/audit.module';
import { ServiceRequestsModule } from '../service-requests/service-requests.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { SocketsModule } from '../infra/sockets/sockets.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [DatabaseModule, AuditModule, ServiceRequestsModule, ReviewsModule, SocketsModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
