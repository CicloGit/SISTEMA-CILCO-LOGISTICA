import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  InventoryMovementType,
  OperationalEventStatus,
  OperationalRiskLevel,
  OrderStatus,
  PickingStatus,
  Prisma,
  SettlementStatus,
  WithdrawalStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryService } from '../inventory/inventory.service';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { ConfirmWithdrawalDto } from './dto/confirm-withdrawal.dto';
import { CreateWithdrawalDto } from './dto/create-withdrawal.dto';
import { WithdrawalsRepository } from './withdrawals.repository';

@Injectable()
export class WithdrawalsService {
  constructor(
    private readonly withdrawalsRepository: WithdrawalsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly inventoryService: InventoryService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const withdrawals = await this.withdrawalsRepository.findMany();
    return user ? this.authorizationScopeService.filterFranchiseOwned(user, withdrawals) : withdrawals;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const withdrawal = await this.withdrawalsRepository.findById(id);
    if (!withdrawal) {
      throw new NotFoundException('Withdrawal not found.');
    }
    if (user && this.authorizationScopeService.filterFranchiseOwned(user, [withdrawal]).length === 0) {
      throw new NotFoundException('Withdrawal not found.');
    }
    return withdrawal;
  }

  async create(dto: CreateWithdrawalDto, user?: AuthenticatedUser) {
    const existing = await this.withdrawalsRepository.findByOrderId(dto.orderId);
    if (existing && existing.status !== WithdrawalStatus.CANCELLED) {
      throw new ConflictException('Withdrawal already exists for this order.');
    }

    const picking = await this.prisma.picking.findUnique({
      where: { orderId: dto.orderId },
      include: { items: true, order: true },
    });
    if (!picking) {
      throw new NotFoundException('Picking not found for this order.');
    }
    if (user) {
      await this.authorizationScopeService.assertFranchiseScope(user, picking.franchiseId);
    }
    if (picking.status !== PickingStatus.RESERVED) {
      throw new BadRequestException('Withdrawal requires picking with reserved stock.');
    }

    const pickupCode = dto.pickupCode?.trim().toUpperCase() ?? this.generatePickupCode();

    const withdrawal = await this.prisma.withdrawal.create({
      data: {
        orderId: dto.orderId,
        franchiseId: picking.franchiseId,
        pickupCode,
        responsibleName: dto.responsibleName.trim(),
        scheduledAt: new Date(dto.scheduledAt),
        status: WithdrawalStatus.READY,
      },
      include: { order: true, franchise: true },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'WITHDRAWAL',
        entityId: withdrawal.id,
        action: 'WITHDRAWAL_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          orderId: withdrawal.orderId,
          pickupCode: withdrawal.pickupCode,
          franchiseId: withdrawal.franchiseId,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: withdrawal.franchise.companyId } },
        aggregateType: 'WITHDRAWAL',
        aggregateId: withdrawal.id,
        eventType: 'WITHDRAWAL_CREATED',
        previousState: null,
        nextState: withdrawal.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.MEDIUM,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          orderId: withdrawal.orderId,
          pickupCode: withdrawal.pickupCode,
        },
      },
    });

    return withdrawal;
  }

  async confirm(id: string, dto: ConfirmWithdrawalDto, user?: AuthenticatedUser) {
    const withdrawal = await this.findById(id, user);
    if (withdrawal.status !== WithdrawalStatus.READY) {
      throw new BadRequestException('Only ready withdrawals can be confirmed.');
    }

    const picking = await this.prisma.picking.findUnique({
      where: { orderId: withdrawal.orderId },
      include: { items: true },
    });
    if (!picking || picking.status !== PickingStatus.RESERVED) {
      throw new BadRequestException('Picking must be reserved to confirm withdrawal.');
    }

    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: withdrawal.orderId },
        include: {
          participations: true,
        },
      });
      if (!order) {
        throw new NotFoundException('Order not found for withdrawal.');
      }

      for (const item of picking.items) {
        await this.inventoryService.applyMovementInTransaction(tx, {
          franchiseId: withdrawal.franchiseId,
          productId: item.productId,
          quantity: item.quantity,
          movementType: InventoryMovementType.WITHDRAWAL_OUT,
          referenceType: 'WITHDRAWAL',
          referenceId: withdrawal.id,
          responsibleName: withdrawal.responsibleName,
          actorUserId: dto.actorUserId,
        });
      }

      const updated = await tx.withdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: WithdrawalStatus.WITHDRAWN,
          withdrawnAt: dto.withdrawnAt ? new Date(dto.withdrawnAt) : new Date(),
        },
        include: { order: true, franchise: true },
      });

      await tx.picking.update({
        where: { id: picking.id },
        data: { status: PickingStatus.COMPLETED },
      });

      await tx.order.update({
        where: { id: updated.orderId },
        data: { status: OrderStatus.CONFIRMED },
      });

      const withdrawnEvent = await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          aggregateType: 'WITHDRAWAL',
          aggregateId: updated.id,
          eventType: 'ORDER_WITHDRAWN',
          previousState: withdrawal.status,
          nextState: updated.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.CRITICAL,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            orderId: updated.orderId,
            withdrawnAt: updated.withdrawnAt?.toISOString() ?? null,
          },
        },
      });

      const settlement = await tx.financialSettlement.create({
        data: {
          organization: { connect: { id: updated.franchise.companyId } },
          event: { connect: { id: withdrawnEvent.id } },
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
        eventType: 'ORDER_WITHDRAWN',
        metadata: {
          withdrawalId: updated.id,
          pickupCode: updated.pickupCode,
          withdrawnAt: updated.withdrawnAt?.toISOString() ?? null,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'WITHDRAWAL',
          entityId: updated.id,
          action: 'WITHDRAWAL_CONFIRMED',
          actorUserId: dto.actorUserId,
          payload: {
            orderId: updated.orderId,
            pickupCode: updated.pickupCode,
            withdrawnAt: updated.withdrawnAt?.toISOString() ?? null,
            settlementId: settlement.id,
          },
        },
      });

      return updated;
    });
  }

  private generatePickupCode(): string {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.floor(Math.random() * 900 + 100);
    return `RET-${timestamp}-${random}`;
  }
}
