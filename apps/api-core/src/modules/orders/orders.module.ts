import { Module } from '@nestjs/common';
import { OrderRoutingModule } from '../order-routing/order-routing.module';
import { PricingModule } from '../pricing/pricing.module';
import { OrdersController } from './orders.controller';
import { OrderEconomicsService } from './order-economics.service';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';

@Module({
  imports: [PricingModule, OrderRoutingModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrdersRepository, OrderEconomicsService],
  exports: [OrdersService],
})
export class OrdersModule {}
