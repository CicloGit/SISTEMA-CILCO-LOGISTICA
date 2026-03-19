import { BadRequestException } from '@nestjs/common';
import { DispatchStatus, TripStatus } from '@prisma/client';
import { assertTripLifecycleOrThrow } from './trips.service';

describe('TripsService', () => {
  it('should reject completing a trip before delivery confirmation', () => {
    expect(() =>
      assertTripLifecycleOrThrow({
        currentStatus: TripStatus.IN_TRANSIT,
        nextStatus: TripStatus.COMPLETED,
        dispatchStatus: DispatchStatus.DISPATCHED,
      }),
    ).toThrow(BadRequestException);
  });
});
