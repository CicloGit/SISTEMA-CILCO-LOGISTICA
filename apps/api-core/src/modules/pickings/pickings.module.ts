import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { PickingsController } from './pickings.controller';
import { PickingsRepository } from './pickings.repository';
import { PickingsService } from './pickings.service';

@Module({
  imports: [InventoryModule],
  controllers: [PickingsController],
  providers: [PickingsService, PickingsRepository],
  exports: [PickingsService],
})
export class PickingsModule {}
