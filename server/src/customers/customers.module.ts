import { Module } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { RedisModule } from '../infra/redis/redis.module';
import { CustomersService } from './customers.service';
import { CustomersController } from './customers.controller';
import { AddressesModule } from '../addresses/addresses.module';

@Module({
  imports: [DatabaseModule, RedisModule, AddressesModule],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
