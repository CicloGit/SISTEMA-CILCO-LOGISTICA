import { BadRequestException } from '@nestjs/common';
import { assertNoBypassOrThrow } from './suppliers.service';

describe('SuppliersService (R4)', () => {
  it('should reject supply request when target franchise bypasses the order franchise', () => {
    expect(() =>
      assertNoBypassOrThrow({
        orderTerritoryId: 'territory-1',
        orderFranchiseId: 'franchise-1',
        territoryId: 'territory-1',
        targetFranchiseId: 'franchise-2',
      }),
    ).toThrow(BadRequestException);
  });
});
