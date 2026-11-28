import { Module } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { RedisModule } from '../infra/redis/redis.module';
import { CustomersService } from './customers.service';

@Module({
  imports: [DatabaseModule, RedisModule],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
