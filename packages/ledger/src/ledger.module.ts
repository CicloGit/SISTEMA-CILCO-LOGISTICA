import { LedgerService } from './ledger.service';

export class LedgerModule {
  readonly service = new LedgerService();
}
