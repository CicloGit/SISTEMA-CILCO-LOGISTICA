import { BadRequestException } from '@nestjs/common';
import { assertDispatchTraceOrThrow } from './dispatches.service';

describe('Dispatch trace validation (R7)', () => {
  it('should reject when net weight is greater than gross weight', () => {
    expect(() =>
      assertDispatchTraceOrThrow({
        routeCode: 'R-01',
        responsibleName: 'Operador',
        grossWeightKg: 100,
        netWeightKg: 120,
      }),
    ).toThrow(BadRequestException);
  });
});
