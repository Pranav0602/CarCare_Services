import { Module, Global } from '@nestjs/common';
import { ServiceStatusGateway } from './service-status.gateway';

@Global()
@Module({
  providers: [ServiceStatusGateway],
  exports: [ServiceStatusGateway],
})
export class SocketsModule {}
