import { BadRequestException } from '@nestjs/common';
import { DispatchStatus, TrackingEventType, TripStatus } from '@prisma/client';
import { assertTrackingCoordinatesOrThrow, assertTrackingLifecycleOrThrow } from './tracking.service';

describe('TrackingService', () => {
  it('should reject POSITION_UPDATE without coordinates', () => {
    expect(() =>
      assertTrackingCoordinatesOrThrow({
        eventType: TrackingEventType.POSITION_UPDATE,
      }),
    ).toThrow(BadRequestException);
  });

  it('should reject DELIVERY_CONFIRMED when trip is not in transit', () => {
    expect(() =>
      assertTrackingLifecycleOrThrow({
        eventType: TrackingEventType.DELIVERY_CONFIRMED,
        tripStatus: TripStatus.PLANNED,
        dispatchStatus: DispatchStatus.DISPATCHED,
      }),
    ).toThrow(BadRequestException);
  });
});
