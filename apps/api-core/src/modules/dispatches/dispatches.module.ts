import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { LedgerModule } from '../ledger/ledger.module';
import { DispatchesController } from './dispatches.controller';
import { DispatchesRepository } from './dispatches.repository';
import { DispatchesService } from './dispatches.service';

@Module({
  imports: [InventoryModule, LedgerModule],
  controllers: [DispatchesController],
  providers: [DispatchesService, DispatchesRepository],
  exports: [DispatchesService],
})
export class DispatchesModule {}
