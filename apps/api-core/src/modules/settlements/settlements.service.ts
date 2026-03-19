import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SettlementStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { ReleaseSettlementDto } from './dto/release-settlement.dto';
import { SettlementsRepository } from './settlements.repository';

export function resolveSettlementStatus(grossAmount: number, releasedAmount: number): SettlementStatus {
  if (releasedAmount <= 0) {
    return SettlementStatus.PENDING;
  }
  if (releasedAmount >= grossAmount) {
    return SettlementStatus.RELEASED;
  }
  return SettlementStatus.PARTIALLY_RELEASED;
}

@Injectable()
export class SettlementsService {
  constructor(
    private readonly settlementsRepository: SettlementsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const settlements = await this.settlementsRepository.findMany();
    return user ? this.authorizationScopeService.filterSettlements(user, settlements) : settlements;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const settlement = await this.settlementsRepository.findById(id);
    if (!settlement) {
      throw new NotFoundException('Settlement not found.');
    }
    if (user && this.authorizationScopeService.filterSettlements(user, [settlement]).length === 0) {
      throw new NotFoundException('Settlement not found.');
    }
    return settlement;
  }

  async create(dto: CreateSettlementDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertOrganizationScope(user, dto.organizationId);
    }
    await this.assertActiveCompany(dto.organizationId);
    await this.assertOptionalEvent(dto.eventId, dto.organizationId);
    await this.assertOptionalOrder(dto.orderId);

    const grossAmount = this.toMoney(dto.grossAmount);
    const retainedAmount = this.toMoney(dto.retainedAmount ?? 0);

    return this.prisma.$transaction(async (tx) => {
      const settlement = await tx.financialSettlement.create({
        data: {
          organization: { connect: { id: dto.organizationId } },
          event: dto.eventId ? { connect: { id: dto.eventId } } : undefined,
          order: dto.orderId ? { connect: { id: dto.orderId } } : undefined,
          grossAmount,
          retainedAmount,
          releasedAmount: new Prisma.Decimal(0),
          settlementStatus: retainedAmount.gt(0) ? SettlementStatus.RETAINED : SettlementStatus.PENDING,
        },
        include: {
          organization: true,
          event: true,
          order: true,
          commissions: true,
        },
      });

      if (settlement.eventId) {
        await tx.operationalEvent.update({
          where: { id: settlement.eventId },
          data: { status: 'SETTLED' },
        });
      }

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'SETTLEMENT',
        entityId: settlement.id,
        eventType: 'SETTLEMENT_CREATED',
        metadata: {
          grossAmount: settlement.grossAmount.toString(),
          retainedAmount: settlement.retainedAmount.toString(),
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'SETTLEMENT',
          entityId: settlement.id,
          action: 'SETTLEMENT_CREATED',
          payload: {
            eventId: settlement.eventId,
            orderId: settlement.orderId,
          },
        },
      });

      return settlement;
    });
  }

  async release(id: string, dto: ReleaseSettlementDto, user?: AuthenticatedUser) {
    const settlement = await this.findById(id, user);
    await this.assertOptionalActiveUser(dto.actorUserId);

    const amount = this.toMoney(dto.amount);
    const gross = new Prisma.Decimal(settlement.grossAmount);
    const currentReleased = new Prisma.Decimal(settlement.releasedAmount);
    const nextReleased = currentReleased.add(amount);

    if (nextReleased.gt(gross)) {
      throw new BadRequestException('Released amount cannot exceed gross amount.');
    }

    const nextStatus = resolveSettlementStatus(gross.toNumber(), nextReleased.toNumber());

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.financialSettlement.update({
        where: { id: settlement.id },
        data: {
          releasedAmount: nextReleased,
          settlementStatus: nextStatus,
          releasedAt: nextStatus === SettlementStatus.RELEASED ? new Date() : settlement.releasedAt,
        },
        include: {
          organization: true,
          event: true,
          order: true,
          commissions: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'SETTLEMENT',
        entityId: updated.id,
        eventType: 'SETTLEMENT_RELEASED',
        metadata: {
          amount: amount.toString(),
          releasedAmount: updated.releasedAmount.toString(),
          status: updated.settlementStatus,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'SETTLEMENT',
          entityId: updated.id,
          action: 'SETTLEMENT_RELEASED',
          actorUserId: dto.actorUserId,
          payload: {
            amount: amount.toString(),
            status: updated.settlementStatus,
            notes: dto.notes?.trim() ?? null,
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

  private async assertOptionalEvent(eventId: string | undefined, companyId: string) {
    if (!eventId) {
      return;
    }
    const event = await this.prisma.operationalEvent.findUnique({
      where: { id: eventId },
      select: { id: true, organizationId: true },
    });
    if (!event || event.organizationId !== companyId) {
      throw new NotFoundException('Operational event not found for this company.');
    }
  }

  private async assertOptionalOrder(orderId?: string) {
    if (!orderId) {
      return;
    }
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true },
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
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
      throw new NotFoundException('User not found or inactive.');
    }
  }

  private toMoney(value: number) {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
