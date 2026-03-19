import { OperationalEventStatus } from '@prisma/client';
import { determineInitialOperationalEventStatus } from './events.service';

describe('determineInitialOperationalEventStatus', () => {
  it('returns evidence pending when proof is required', () => {
    expect(determineInitialOperationalEventStatus(true)).toBe(OperationalEventStatus.EVIDENCE_PENDING);
  });

  it('returns ready when proof is not required', () => {
    expect(determineInitialOperationalEventStatus(false)).toBe(OperationalEventStatus.READY);
  });
});
