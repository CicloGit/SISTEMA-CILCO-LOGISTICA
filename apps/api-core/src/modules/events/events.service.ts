import { Injectable, NotFoundException } from '@nestjs/common';
import { OperationalEventStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateOperationalEventDto } from './dto/create-operational-event.dto';
import { TransitionOperationalEventDto } from './dto/transition-operational-event.dto';
import { EventsRepository } from './events.repository';

export function determineInitialOperationalEventStatus(
  evidenceRequired: boolean,
): OperationalEventStatus {
  return evidenceRequired ? OperationalEventStatus.EVIDENCE_PENDING : OperationalEventStatus.READY;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly eventsRepository: EventsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const events = await this.eventsRepository.findMany();
    return user ? this.authorizationScopeService.filterByOrganization(user, events) : events;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const event = await this.eventsRepository.findById(id);
    if (!event) {
      throw new NotFoundException('Operational event not found.');
    }
    if (user && this.authorizationScopeService.filterByOrganization(user, [event]).length === 0) {
      throw new NotFoundException('Operational event not found.');
    }

    return event;
  }

  async create(dto: CreateOperationalEventDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertOrganizationScope(user, dto.organizationId);
    }
    await this.assertActiveCompany(dto.organizationId);
    await this.assertOptionalActiveUser(dto.triggeredByUserId);

    const evidenceRequired = dto.evidenceRequired ?? false;
    const status = determineInitialOperationalEventStatus(evidenceRequired);

    return this.prisma.$transaction(async (tx) => {
      const event = await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: dto.organizationId } },
          aggregateType: dto.aggregateType.trim().toUpperCase(),
          aggregateId: dto.aggregateId.trim(),
          eventType: dto.eventType.trim().toUpperCase(),
          previousState: dto.previousState?.trim(),
          nextState: dto.nextState?.trim(),
          triggeredByUser: dto.triggeredByUserId ? { connect: { id: dto.triggeredByUserId } } : undefined,
          riskLevel: dto.riskLevel,
          evidenceRequired,
          status,
          payload: dto.payload as Prisma.InputJsonValue | undefined,
        },
        include: {
          organization: true,
          triggeredByUser: true,
          evidences: true,
          settlements: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'OPERATIONAL_EVENT',
        entityId: event.id,
        eventType: event.eventType,
        metadata: {
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          status: event.status,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'OPERATIONAL_EVENT',
          entityId: event.id,
          action: 'OPERATIONAL_EVENT_RECORDED',
          actorUserId: event.triggeredByUserId,
          payload: {
            aggregateType: event.aggregateType,
            aggregateId: event.aggregateId,
            eventType: event.eventType,
            status: event.status,
          },
        },
      });

      return event;
    });
  }

  async transition(id: string, dto: TransitionOperationalEventDto, user?: AuthenticatedUser) {
    const current = await this.findById(id, user);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.operationalEvent.update({
        where: { id: current.id },
        data: {
          previousState: dto.previousState?.trim() ?? current.previousState,
          nextState: dto.nextState?.trim() ?? current.nextState,
          status: dto.status ?? current.status,
          payload:
            dto.payload === undefined
              ? current.payload === null
                ? Prisma.JsonNull
                : current.payload
              : (dto.payload as Prisma.InputJsonValue),
        },
        include: {
          organization: true,
          triggeredByUser: true,
          evidences: true,
          settlements: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'OPERATIONAL_EVENT',
        entityId: updated.id,
        eventType: 'OPERATIONAL_EVENT_TRANSITIONED',
        metadata: {
          previousState: current.previousState,
          nextState: updated.nextState,
          status: updated.status,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'OPERATIONAL_EVENT',
          entityId: updated.id,
          actorUserId: updated.triggeredByUserId,
          action: 'OPERATIONAL_EVENT_TRANSITIONED',
          payload: {
            previousState: current.previousState,
            nextState: updated.nextState,
            previousStatus: current.status,
            status: updated.status,
          },
        },
      });

      return updated;
    });
  }

  private async assertActiveCompany(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
  }

  private async assertOptionalActiveUser(userId?: string) {
    if (!userId) {
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException('Triggered by user not found or inactive.');
    }
  }
}
