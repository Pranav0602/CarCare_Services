import { Module } from '@nestjs/common';
import { DatabaseModule } from '../infra/database/database.module';
import { GaragesService } from './garages.service';
import { GaragesController } from './garages.controller';

@Module({
  imports: [DatabaseModule],
  providers: [GaragesService],
  controllers: [GaragesController],
  exports: [GaragesService],
})
export class GaragesModule {}
