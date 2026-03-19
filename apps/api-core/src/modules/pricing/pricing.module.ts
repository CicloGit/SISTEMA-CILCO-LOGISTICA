import { Module } from '@nestjs/common';
import { TerritoriesModule } from '../territories/territories.module';
import { PricingController } from './pricing.controller';
import { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';

@Module({
  imports: [TerritoriesModule],
  controllers: [PricingController],
  providers: [PricingService, PricingRepository],
  exports: [PricingService, PricingRepository],
})
export class PricingModule {}
