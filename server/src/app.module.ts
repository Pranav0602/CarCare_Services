import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './infra/database/database.module';
import { RedisModule } from './infra/redis/redis.module';
import { QueuesModule } from './infra/queues/queues.module';
import { SocketsModule } from './infra/sockets/sockets.module';
import { AuthModule } from './auth/auth.module';
import { CustomersModule } from './customers/customers.module';
import { AddressesModule } from './addresses/addresses.module';
import { VehiclesModule } from './vehicles/vehicles.module';
import { GaragesModule } from './garages/garages.module';
import { ServicesModule } from './services/services.module';
import { ServiceRequestsModule } from './service-requests/service-requests.module';
import { QuotesModule } from './quotes/quotes.module';
import { ReviewsModule } from './reviews/reviews.module';
import { UploadsModule } from './uploads/uploads.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './common/audit/audit.module';
import { AdminModule } from './admin/admin.module';
import { GeoModule } from './geo/geo.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.production'],
    }),
    DatabaseModule,
    RedisModule,
    QueuesModule,
    SocketsModule,
    AuthModule,
    CustomersModule,
    AddressesModule,
    VehiclesModule,
    GaragesModule,
    ServicesModule,
    ServiceRequestsModule,
    QuotesModule,
    ReviewsModule,
    UploadsModule,
    NotificationsModule,
    AuditModule,
    AdminModule,
    GeoModule,
  ],
})
export class AppModule {}
