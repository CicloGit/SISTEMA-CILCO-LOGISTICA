import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DispatchStatus,
  InventoryMovementType,
  OperationalEventStatus,
  OperationalRiskLevel,
  OrderStatus,
  PickingStatus,
  Prisma,
  SettlementStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryService } from '../inventory/inventory.service';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateDispatchDto } from './dto/create-dispatch.dto';
import { DeliverDispatchDto } from './dto/deliver-dispatch.dto';
import { DispatchesRepository } from './dispatches.repository';

export function assertDispatchTraceOrThrow(input: {
  routeCode: string;
  responsibleName: string;
  grossWeightKg: number;
  netWeightKg: number;
}): void {
  if (!input.routeCode?.trim()) {
    throw new BadRequestException('routeCode is required for dispatch.');
  }
  if (!input.responsibleName?.trim()) {
    throw new BadRequestException('responsibleName is required for dispatch.');
  }
  if (input.grossWeightKg <= 0 || input.netWeightKg <= 0) {
    throw new BadRequestException('Dispatch weights must be greater than zero.');
  }
  if (input.netWeightKg > input.grossWeightKg) {
    throw new BadRequestException('netWeightKg cannot be greater than grossWeightKg.');
  }
}

@Injectable()
export class DispatchesService {
  constructor(
    private readonly dispatchesRepository: DispatchesRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly inventoryService: InventoryService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const dispatches = await this.dispatchesRepository.findMany();
    return user ? this.authorizationScopeService.filterDispatches(user, dispatches) : dispatches;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const dispatch = await this.dispatchesRepository.findById(id);
    if (!dispatch) {
      throw new NotFoundException('Dispatch not found.');
    }
    if (user && this.authorizationScopeService.filterDispatches(user, [dispatch]).length === 0) {
      throw new NotFoundException('Dispatch not found.');
    }
    return dispatch;
  }

  async create(dto: CreateDispatchDto, user?: AuthenticatedUser) {
    assertDispatchTraceOrThrow({
      routeCode: dto.routeCode,
      responsibleName: dto.responsibleName,
      grossWeightKg: dto.grossWeightKg,
      netWeightKg: dto.netWeightKg,
    });

    const existingDispatch = await this.dispatchesRepository.findByOrderId(dto.orderId);
    if (existingDispatch && existingDispatch.status !== DispatchStatus.CANCELLED) {
      throw new ConflictException('Dispatch already exists for this order.');
    }

    const picking = await this.prisma.picking.findUnique({
      where: { orderId: dto.orderId },
      include: {
        items: true,
        order: true,
      },
    });
    if (!picking) {
      throw new NotFoundException('Picking not found for this order.');
    }
    if (user) {
      if (user.role === 'LOGISTICS_OPERATOR') {
        throw new BadRequestException('Logistics operator cannot create dispatch without an assigned trip.');
      }
      await this.authorizationScopeService.assertFranchiseScope(user, picking.franchiseId);
    }
    if (picking.status !== PickingStatus.RESERVED) {
      throw new BadRequestException('Dispatch requires picking with reserved stock.');
    }

    return this.prisma.$transaction(async (tx) => {
      const dispatch = await tx.dispatch.create({
        data: {
          orderId: dto.orderId,
          franchiseId: picking.franchiseId,
          routeCode: dto.routeCode.trim().toUpperCase(),
          responsibleName: dto.responsibleName.trim(),
          plannedAt: new Date(dto.plannedAt),
          dispatchedAt: new Date(),
          grossWeightKg: this.toWeight(dto.grossWeightKg),
          netWeightKg: this.toWeight(dto.netWeightKg),
          status: DispatchStatus.DISPATCHED,
        },
        include: {
          order: true,
          franchise: true,
        },
      });

      for (const item of picking.items) {
        await this.inventoryService.applyMovementInTransaction(tx, {
          franchiseId: dispatch.franchiseId,
          productId: item.productId,
          quantity: item.quantity,
          movementType: InventoryMovementType.DISPATCH_OUT,
          referenceType: 'DISPATCH',
          referenceId: dispatch.id,
          routeCode: dispatch.routeCode,
          responsibleName: dispatch.responsibleName,
          actorUserId: dto.actorUserId,
        });
      }

      await tx.picking.update({
        where: { id: picking.id },
        data: { status: PickingStatus.COMPLETED },
      });

      await tx.order.update({
        where: { id: dto.orderId },
        data: { status: OrderStatus.CONFIRMED },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'ORDER',
        entityId: dto.orderId,
        eventType: 'ORDER_DISPATCHED',
        metadata: {
          dispatchId: dispatch.id,
          routeCode: dispatch.routeCode,
          responsibleName: dispatch.responsibleName,
          grossWeightKg: dispatch.grossWeightKg.toString(),
          netWeightKg: dispatch.netWeightKg.toString(),
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'DISPATCH',
          entityId: dispatch.id,
          action: 'DISPATCH_CREATED',
          actorUserId: dto.actorUserId,
          payload: {
            orderId: dispatch.orderId,
            franchiseId: dispatch.franchiseId,
            routeCode: dispatch.routeCode,
            responsibleName: dispatch.responsibleName,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: dispatch.franchise.companyId } },
          aggregateType: 'DISPATCH',
          aggregateId: dispatch.id,
          eventType: 'DISPATCH_CREATED',
          previousState: null,
          nextState: dispatch.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.HIGH,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            orderId: dispatch.orderId,
            routeCode: dispatch.routeCode,
            responsibleName: dispatch.responsibleName,
          },
        },
      });

      return dispatch;
    });
  }

  async deliver(id: string, dto: DeliverDispatchDto, user?: AuthenticatedUser) {
    const dispatch = await this.findById(id, user);
    if (dispatch.status !== DispatchStatus.DISPATCHED) {
      throw new BadRequestException('Only dispatched records can be delivered.');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: dispatch.orderId },
        include: {
          participations: true,
          customerCompany: true,
        },
      });
      if (!order) {
        throw new NotFoundException('Order not found for dispatch.');
      }

      const updated = await tx.dispatch.update({
        where: { id: dispatch.id },
        data: {
          status: DispatchStatus.DELIVERED,
          deliveredAt: dto.deliveredAt ? new Date(dto.deliveredAt) : new Date(),
        },
        include: {
          order: true,
          franchise: true,
        },
      });

      const deliveredEvent = await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          aggregateType: 'DISPATCH',
          aggregateId: updated.id,
          eventType: 'ORDER_DELIVERED',
          previousState: dispatch.status,
          nextState: updated.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.CRITICAL,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            orderId: updated.orderId,
            deliveredAt: updated.deliveredAt?.toISOString() ?? null,
          },
        },
      });

      const settlement = await tx.financialSettlement.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          event: { connect: { id: deliveredEvent.id } },
          order: { connect: { id: updated.orderId } },
          grossAmount: order.totalAmount,
          retainedAmount: new Prisma.Decimal(0),
          releasedAmount: new Prisma.Decimal(0),
          settlementStatus: SettlementStatus.PENDING,
        },
      });

      for (const participation of order.participations) {
        if (!participation.companyId) {
          continue;
        }

        await tx.financialCommission.create({
          data: {
            organizationId: updated.franchise.companyId,
            settlement: { connect: { id: settlement.id } },
            beneficiaryCompany: { connect: { id: participation.companyId } },
            commissionType: participation.role,
            percentage: participation.percentage,
            amount: participation.amount,
          },
        });
      }

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'ORDER',
        entityId: updated.orderId,
        eventType: 'ORDER_DELIVERED',
        metadata: {
          dispatchId: updated.id,
          deliveredAt: updated.deliveredAt?.toISOString() ?? null,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'DISPATCH',
          entityId: updated.id,
          action: 'DISPATCH_DELIVERED',
          actorUserId: dto.actorUserId,
          payload: {
            orderId: updated.orderId,
            deliveredAt: updated.deliveredAt?.toISOString() ?? null,
            settlementId: settlement.id,
          },
        },
      });

      return updated;
    });
  }

  private toWeight(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(3));
  }
}
