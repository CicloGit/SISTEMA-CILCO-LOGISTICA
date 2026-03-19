import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { DivergencesController } from './divergences.controller';
import { DivergencesRepository } from './divergences.repository';
import { DivergencesService } from './divergences.service';

@Module({
  imports: [LedgerModule],
  controllers: [DivergencesController],
  providers: [DivergencesService, DivergencesRepository],
  exports: [DivergencesService],
})
export class DivergencesModule {}
