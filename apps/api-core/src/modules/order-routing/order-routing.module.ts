import { Module } from '@nestjs/common';
import { TerritoriesModule } from '../territories/territories.module';
import { OrderRoutingController } from './order-routing.controller';
import { OrderRoutingService } from './order-routing.service';

@Module({
  imports: [TerritoriesModule],
  controllers: [OrderRoutingController],
  providers: [OrderRoutingService],
  exports: [OrderRoutingService],
})
export class OrderRoutingModule {}
