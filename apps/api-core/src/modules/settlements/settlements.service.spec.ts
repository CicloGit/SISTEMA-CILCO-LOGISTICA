import { SettlementStatus } from '@prisma/client';
import { resolveSettlementStatus } from './settlements.service';

describe('resolveSettlementStatus', () => {
  it('returns pending when nothing was released', () => {
    expect(resolveSettlementStatus(100, 0)).toBe(SettlementStatus.PENDING);
  });

  it('returns partially released when amount is below gross', () => {
    expect(resolveSettlementStatus(100, 40)).toBe(SettlementStatus.PARTIALLY_RELEASED);
  });

  it('returns released when amount reaches the gross value', () => {
    expect(resolveSettlementStatus(100, 100)).toBe(SettlementStatus.RELEASED);
  });
});
