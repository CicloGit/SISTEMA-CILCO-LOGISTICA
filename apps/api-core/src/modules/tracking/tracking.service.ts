import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DispatchStatus, Prisma, TrackingEventType, TripStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateTrackingEventDto } from './dto/create-tracking-event.dto';
import { TrackingRepository } from './tracking.repository';

export function assertTrackingCoordinatesOrThrow(input: {
  eventType: TrackingEventType;
  latitude?: number;
  longitude?: number;
}) {
  if (input.eventType === TrackingEventType.POSITION_UPDATE) {
    const hasLat = typeof input.latitude === 'number';
    const hasLng = typeof input.longitude === 'number';
    if (!hasLat || !hasLng) {
      throw new BadRequestException('POSITION_UPDATE requires latitude and longitude.');
    }
  }
}

export function assertTrackingLifecycleOrThrow(input: {
  eventType: TrackingEventType;
  tripStatus: TripStatus;
  dispatchStatus: DispatchStatus;
}) {
  if (input.tripStatus === TripStatus.CANCELLED || input.tripStatus === TripStatus.COMPLETED) {
    throw new BadRequestException('Tracking events cannot be added to completed or cancelled trips.');
  }

  if (input.eventType === TrackingEventType.CHECK_IN) {
    if (input.tripStatus !== TripStatus.PLANNED && input.tripStatus !== TripStatus.IN_TRANSIT) {
      throw new BadRequestException('CHECK_IN is only valid for planned or in-transit trips.');
    }
    return;
  }

  if (
    input.eventType === TrackingEventType.POSITION_UPDATE ||
    input.eventType === TrackingEventType.OCCURRENCE
  ) {
    if (input.tripStatus !== TripStatus.IN_TRANSIT) {
      throw new BadRequestException('Tracking updates require the trip to be in transit.');
    }
    if (input.dispatchStatus !== DispatchStatus.DISPATCHED) {
      throw new BadRequestException('Tracking updates require the dispatch to remain dispatched.');
    }
    return;
  }

  if (input.eventType === TrackingEventType.DELIVERY_CONFIRMED) {
    if (input.tripStatus !== TripStatus.IN_TRANSIT) {
      throw new BadRequestException('Delivery confirmation requires the trip to be in transit.');
    }
    if (input.dispatchStatus !== DispatchStatus.DISPATCHED) {
      throw new BadRequestException('Delivery confirmation requires the dispatch to be dispatched.');
    }
  }
}

@Injectable()
export class TrackingService {
  constructor(
    private readonly trackingRepository: TrackingRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findByTripId(tripId: string, user?: AuthenticatedUser) {
    const events = await this.trackingRepository.findByTripId(tripId);
    return user ? this.authorizationScopeService.filterTrips(user, events) : events;
  }

  async createEvent(dto: CreateTrackingEventDto, user?: AuthenticatedUser) {
    assertTrackingCoordinatesOrThrow({
      eventType: dto.eventType,
      latitude: dto.latitude,
      longitude: dto.longitude,
    });

    const trip = await this.prisma.trip.findUnique({
      where: { id: dto.tripId },
      include: {
        dispatch: true,
      },
    });
    if (!trip) {
      throw new NotFoundException('Trip not found.');
    }
    if (user) {
      await this.authorizationScopeService.assertLogisticsCompanyScope(user, trip.logisticsCompanyId);
    }
    assertTrackingLifecycleOrThrow({
      eventType: dto.eventType,
      tripStatus: trip.status,
      dispatchStatus: trip.dispatch.status,
    });

    return this.prisma.$transaction(async (tx) => {
      const event = await tx.trackingEvent.create({
        data: {
          tripId: dto.tripId,
          eventType: dto.eventType,
          latitude: dto.latitude !== undefined ? this.toCoordinate(dto.latitude) : undefined,
          longitude: dto.longitude !== undefined ? this.toCoordinate(dto.longitude) : undefined,
          note: dto.note?.trim(),
          occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'TRIP',
        entityId: dto.tripId,
        eventType: `TRIP_${dto.eventType}`,
        metadata: {
          dispatchId: trip.dispatchId,
          latitude: event.latitude?.toString() ?? null,
          longitude: event.longitude?.toString() ?? null,
          occurredAt: event.occurredAt.toISOString(),
        },
      });

      if (dto.eventType === TrackingEventType.DELIVERY_CONFIRMED) {
        await tx.dispatch.update({
          where: { id: trip.dispatchId },
          data: {
            status: DispatchStatus.DELIVERED,
            deliveredAt: event.occurredAt,
          },
        });
        await tx.trip.update({
          where: { id: trip.id },
          data: {
            status: TripStatus.COMPLETED,
            finishedAt: event.occurredAt,
          },
        });

        await this.ledgerWriterService.appendEventInTransaction(tx, {
          entityType: 'ORDER',
          entityId: trip.dispatch.orderId,
          eventType: 'ORDER_DELIVERED_BY_TRACKING',
          metadata: {
            tripId: trip.id,
            dispatchId: trip.dispatchId,
            occurredAt: event.occurredAt.toISOString(),
          },
        });
      }

      await tx.auditEvent.create({
        data: {
          entityType: 'TRACKING_EVENT',
          entityId: event.id,
          action: 'TRACKING_EVENT_CREATED',
          actorUserId: dto.actorUserId,
          payload: {
            tripId: event.tripId,
            eventType: event.eventType,
            occurredAt: event.occurredAt.toISOString(),
          },
        },
      });

      return event;
    });
  }

  private toCoordinate(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(7));
  }
}
