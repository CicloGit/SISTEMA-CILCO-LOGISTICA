import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ADMIN_ONLY_ROLES,
  ALL_AUTHENTICATED_ROLES,
} from '../auth/authorization.constants';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreatePriceDto } from './dto/create-price.dto';
import { ResolvePriceDto } from './dto/resolve-price.dto';
import { PricingService } from './pricing.service';

@Roles(...ALL_AUTHENTICATED_ROLES)
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Post()
  @Roles(...ADMIN_ONLY_ROLES)
  create(@Body() dto: CreatePriceDto) {
    return this.pricingService.create(dto);
  }

  @Get()
  findMany() {
    return this.pricingService.findMany();
  }

  @Post('resolve')
  resolve(@Body() dto: ResolvePriceDto) {
    return this.pricingService.resolvePrice(dto);
  }
}
