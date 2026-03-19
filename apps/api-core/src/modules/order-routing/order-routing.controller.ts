import { Body, Controller, Post } from '@nestjs/common';
import { ResolveOrderRoutingDto } from './dto/resolve-order-routing.dto';
import { OrderRoutingService } from './order-routing.service';

@Controller('order-routing')
export class OrderRoutingController {
  constructor(private readonly orderRoutingService: OrderRoutingService) {}

  @Post('resolve')
  resolve(@Body() dto: ResolveOrderRoutingDto) {
    return this.orderRoutingService.resolveOrderContext(dto);
  }
}
