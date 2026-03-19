import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CompanyType, DispatchStatus, TripStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateTripDto } from './dto/create-trip.dto';
import { CompleteTripDto } from './dto/complete-trip.dto';
import { StartTripDto } from './dto/start-trip.dto';
import { TripsRepository } from './trips.repository';

export function assertTripLifecycleOrThrow(input: {
  currentStatus: TripStatus;
  nextStatus: TripStatus;
  dispatchStatus: DispatchStatus;
}) {
  if (input.currentStatus === input.nextStatus) {
    return;
  }

  if (input.currentStatus === TripStatus.CANCELLED || input.currentStatus === TripStatus.COMPLETED) {
    throw new BadRequestException('Completed or cancelled trips cannot change status.');
  }

  if (input.nextStatus === TripStatus.IN_TRANSIT) {
    if (input.currentStatus !== TripStatus.PLANNED) {
      throw new BadRequestException('Only planned trips can start transit.');
    }
    if (input.dispatchStatus !== DispatchStatus.DISPATCHED) {
      throw new BadRequestException('Trip can only start while the dispatch is in dispatched status.');
    }
    return;
  }

  if (input.nextStatus === TripStatus.COMPLETED) {
    if (input.currentStatus !== TripStatus.IN_TRANSIT) {
      throw new BadRequestException('Only trips in transit can be completed.');
    }
    if (input.dispatchStatus !== DispatchStatus.DELIVERED) {
      throw new BadRequestException('Trip can only be completed after delivery is confirmed.');
    }
  }
}

@Injectable()
export class TripsService {
  constructor(
    private readonly tripsRepository: TripsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const trips = await this.tripsRepository.findMany();
    return user ? this.authorizationScopeService.filterTrips(user, trips) : trips;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const trip = await this.tripsRepository.findById(id);
    if (!trip) {
      throw new NotFoundException('Trip not found.');
    }
    if (user && this.authorizationScopeService.filterTrips(user, [trip]).length === 0) {
      throw new NotFoundException('Trip not found.');
    }
    return trip;
  }

  async create(dto: CreateTripDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertLogisticsCompanyScope(user, dto.logisticsCompanyId);
    }
    const existing = await this.tripsRepository.findByDispatchId(dto.dispatchId);
    if (existing) {
      throw new ConflictException('Trip already exists for this dispatch.');
    }

    const dispatch = await this.prisma.dispatch.findUnique({
      where: { id: dto.dispatchId },
      include: { order: true, franchise: true },
    });
    if (!dispatch) {
      throw new NotFoundException('Dispatch not found.');
    }
    if (dispatch.status !== DispatchStatus.DISPATCHED) {
      throw new BadRequestException('Trip can only be created for dispatched records.');
    }

    const logisticsCompany = await this.prisma.company.findUnique({
      where: { id: dto.logisticsCompanyId },
      select: { id: true, type: true, isActive: true },
    });
    if (!logisticsCompany || !logisticsCompany.isActive) {
      throw new NotFoundException('Logistics company not found or inactive.');
    }
    if (logisticsCompany.type !== CompanyType.LOGISTICA) {
      throw new BadRequestException('Company type must be LOGISTICA for trip assignment.');
    }

    const startedAt = dto.startedAt ? new Date(dto.startedAt) : null;
    const status = startedAt ? TripStatus.IN_TRANSIT : TripStatus.PLANNED;

    const trip = await this.prisma.trip.create({
      data: {
        dispatchId: dto.dispatchId,
        logisticsCompanyId: dto.logisticsCompanyId,
        routeCode: dispatch.routeCode,
        vehiclePlate: dto.vehiclePlate.trim().toUpperCase(),
        driverName: dto.driverName.trim(),
        startedAt,
        status,
      },
      include: {
        dispatch: { include: { order: true, franchise: true } },
        logisticsCompany: true,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TRIP',
        entityId: trip.id,
        action: 'TRIP_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          dispatchId: trip.dispatchId,
          logisticsCompanyId: trip.logisticsCompanyId,
          routeCode: trip.routeCode,
          status: trip.status,
        },
      },
    });

    return trip;
  }

  async start(id: string, dto: StartTripDto, user?: AuthenticatedUser) {
    const trip = await this.findById(id, user);
    assertTripLifecycleOrThrow({
      currentStatus: trip.status,
      nextStatus: TripStatus.IN_TRANSIT,
      dispatchStatus: trip.dispatch.status,
    });

    const updated = await this.prisma.trip.update({
      where: { id: trip.id },
      data: {
        status: TripStatus.IN_TRANSIT,
        startedAt: dto.startedAt ? new Date(dto.startedAt) : new Date(),
      },
      include: {
        dispatch: true,
        logisticsCompany: true,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TRIP',
        entityId: updated.id,
        action: 'TRIP_STARTED',
        actorUserId: dto.actorUserId,
        payload: {
          startedAt: updated.startedAt?.toISOString() ?? null,
        },
      },
    });

    return updated;
  }

  async complete(id: string, dto: CompleteTripDto, user?: AuthenticatedUser) {
    const trip = await this.findById(id, user);
    assertTripLifecycleOrThrow({
      currentStatus: trip.status,
      nextStatus: TripStatus.COMPLETED,
      dispatchStatus: trip.dispatch.status,
    });

    const updated = await this.prisma.trip.update({
      where: { id: trip.id },
      data: {
        status: TripStatus.COMPLETED,
        finishedAt: dto.finishedAt ? new Date(dto.finishedAt) : new Date(),
      },
      include: {
        dispatch: true,
        logisticsCompany: true,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TRIP',
        entityId: updated.id,
        action: 'TRIP_COMPLETED',
        actorUserId: dto.actorUserId,
        payload: {
          finishedAt: updated.finishedAt?.toISOString() ?? null,
        },
      },
    });

    return updated;
  }
}
