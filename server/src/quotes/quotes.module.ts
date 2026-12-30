import { Module } from '@nestjs/common';
import { ServiceRequestsModule } from '../service-requests/service-requests.module';
import { DatabaseModule } from '../infra/database/database.module';
import { SocketsModule } from '../infra/sockets/sockets.module';
import { QuotesService } from './quotes.service';
import { QuotesController, QuotePatchController } from './quotes.controller';

@Module({
  imports: [ServiceRequestsModule, DatabaseModule, SocketsModule],
  controllers: [QuotesController, QuotePatchController],
  providers: [QuotesService],
})
export class QuotesModule {}
