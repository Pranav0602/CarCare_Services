import { Module, Global } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { RedisModule } from '../infra/redis/redis.module';
import { QueuesModule } from '../infra/queues/queues.module';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Global()
@Global()
@Module({
  imports: [DatabaseModule, RedisModule, QueuesModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard, RateLimitGuard],
  exports: [AuthService],
})
export class AuthModule {}
