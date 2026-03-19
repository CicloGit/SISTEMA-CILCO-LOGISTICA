import { Module } from '@nestjs/common';
import { LedgerWriterService } from './ledger-writer.service';

@Module({
  providers: [LedgerWriterService],
  exports: [LedgerWriterService],
})
export class LedgerModule {}
