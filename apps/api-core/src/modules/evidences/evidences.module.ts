import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { EvidencesController } from './evidences.controller';
import { EvidencesRepository } from './evidences.repository';
import { EvidencesService } from './evidences.service';

@Module({
  imports: [LedgerModule],
  controllers: [EvidencesController],
  providers: [EvidencesService, EvidencesRepository],
  exports: [EvidencesService, EvidencesRepository],
})
export class EvidencesModule {}
