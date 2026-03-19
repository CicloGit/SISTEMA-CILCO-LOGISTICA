import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CommissionStatus,
  DivergenceStatus,
  Prisma,
  SettlementStatus,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ReportsQueryDto } from './dto/reports-query.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getExecutiveSummary(query: ReportsQueryDto, user?: AuthenticatedUser) {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);
    const franchiseIds = await this.resolveScopedFranchiseIds(user, query.franchiseId);
    const orderWhere: Prisma.OrderWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(query.territoryId ? { territoryId: query.territoryId } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const contractWhere: Prisma.ContractWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [ordersTotal, ordersByStatus, orderTotals, contractsByStatus, participationsTotals] =
      await Promise.all([
        this.prisma.order.count({ where: orderWhere }),
        this.prisma.order.groupBy({
          by: ['status'],
          where: orderWhere,
          _count: { _all: true },
        }),
        this.prisma.order.aggregate({
          where: orderWhere,
          _sum: {
            subtotalAmount: true,
            discountAmount: true,
            freightAmount: true,
            totalAmount: true,
          },
        }),
        this.prisma.contract.groupBy({
          by: ['status'],
          where: contractWhere,
          _count: { _all: true },
        }),
        this.prisma.orderParticipation.aggregate({
          where: {
            order: orderWhere,
          },
          _sum: {
            amount: true,
          },
        }),
      ]);

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
        franchiseId: query.franchiseId ?? null,
        territoryId: query.territoryId ?? null,
      },
      orders: {
        total: ordersTotal,
        byStatus: this.toGroupCountMap(ordersByStatus, 'status'),
        amounts: {
          subtotal: this.toNumber(orderTotals._sum.subtotalAmount),
          discount: this.toNumber(orderTotals._sum.discountAmount),
          freight: this.toNumber(orderTotals._sum.freightAmount),
          total: this.toNumber(orderTotals._sum.totalAmount),
        },
      },
      contracts: {
        byStatus: this.toGroupCountMap(contractsByStatus, 'status'),
      },
      participations: {
        totalAmount: this.toNumber(participationsTotals._sum.amount),
      },
    };
  }

  async getOperationsSummary(query: ReportsQueryDto, user?: AuthenticatedUser) {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);
    const franchiseIds = await this.resolveScopedFranchiseIds(user, query.franchiseId);

    const supplyWhere: Prisma.SupplyRequestWhereInput = {
      ...(franchiseIds ? { targetFranchiseId: { in: franchiseIds } } : {}),
      ...(query.territoryId ? { territoryId: query.territoryId } : {}),
      ...(user?.role === UserRole.SUPPLIER_OPERATOR && user.companyId
        ? { supplierCompanyId: user.companyId }
        : {}),
      ...(user?.role === UserRole.PRODUCER_OPERATOR && user.companyId
        ? { producerCompanyId: user.companyId }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const receiptWhere: Prisma.ReceiptWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const dispatchWhere: Prisma.DispatchWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const tripWhere: Prisma.TripWhereInput = {
      ...(franchiseIds
        ? {
            dispatch: {
              franchiseId: { in: franchiseIds },
            },
          }
        : {}),
      ...(user?.role === UserRole.LOGISTICS_OPERATOR && user.companyId
        ? { logisticsCompanyId: user.companyId }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const movementWhere: Prisma.InventoryMovementWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [supplyByStatus, receiptsByStatus, dispatchByStatus, tripsByStatus, movementByType, balances] =
      await Promise.all([
        this.prisma.supplyRequest.groupBy({
          by: ['status'],
          where: supplyWhere,
          _count: { _all: true },
        }),
        this.prisma.receipt.groupBy({
          by: ['status'],
          where: receiptWhere,
          _count: { _all: true },
        }),
        this.prisma.dispatch.groupBy({
          by: ['status'],
          where: dispatchWhere,
          _count: { _all: true },
        }),
        this.prisma.trip.groupBy({
          by: ['status'],
          where: tripWhere,
          _count: { _all: true },
        }),
        this.prisma.inventoryMovement.groupBy({
          by: ['movementType'],
          where: movementWhere,
          _count: { _all: true },
        }),
        this.prisma.inventoryBalance.aggregate({
          where: franchiseIds ? { franchiseId: { in: franchiseIds } } : undefined,
          _sum: {
            availableQty: true,
            reservedQty: true,
          },
        }),
      ]);

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
        franchiseId: query.franchiseId ?? null,
        territoryId: query.territoryId ?? null,
      },
      supplyRequests: {
        byStatus: this.toGroupCountMap(supplyByStatus, 'status'),
      },
      receipts: {
        byStatus: this.toGroupCountMap(receiptsByStatus, 'status'),
      },
      dispatches: {
        byStatus: this.toGroupCountMap(dispatchByStatus, 'status'),
      },
      trips: {
        byStatus: this.toGroupCountMap(tripsByStatus, 'status'),
      },
      inventory: {
        movementsByType: this.toGroupCountMap(movementByType, 'movementType'),
        balances: {
          availableQty: this.toNumber(balances._sum.availableQty),
          reservedQty: this.toNumber(balances._sum.reservedQty),
        },
      },
    };
  }

  async getComplianceSummary(query: ReportsQueryDto, user?: AuthenticatedUser) {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);
    const agingDays = query.agingDays ?? 7;
    const agingCutoff = new Date();
    agingCutoff.setDate(agingCutoff.getDate() - agingDays);
    const franchiseIds = await this.resolveScopedFranchiseIds(user, query.franchiseId);

    const divergenceWhere: Prisma.DivergenceWhereInput = {
      ...(franchiseIds
        ? {
            OR: [
              { contract: { franchiseId: { in: franchiseIds } } },
              { technicalVisit: { franchiseId: { in: franchiseIds } } },
            ],
          }
        : {}),
      ...(user?.role === UserRole.TECHNICIAN && user.companyId
        ? { technicalVisit: { technicalCompanyId: user.companyId } }
        : {}),
      ...(user?.role === UserRole.PRODUCER_OPERATOR && user.companyId
        ? { technicalVisit: { producerCompanyId: user.companyId } }
        : {}),
      ...(dateFilter ? { detectedAt: dateFilter } : {}),
    };

    const approvalWhere: Prisma.ApprovalWhereInput = {
      ...(dateFilter ? { requestedAt: dateFilter } : {}),
      ...(franchiseIds
        ? {
            OR: [
              { contract: { franchiseId: { in: franchiseIds } } },
              { technicalVisit: { franchiseId: { in: franchiseIds } } },
              { divergence: { contract: { franchiseId: { in: franchiseIds } } } },
              { divergence: { technicalVisit: { franchiseId: { in: franchiseIds } } } },
            ],
          }
        : {}),
    };

    const technicalVisitWhere: Prisma.TechnicalVisitWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(query.territoryId ? { territoryId: query.territoryId } : {}),
      ...(user?.role === UserRole.TECHNICIAN && user.companyId
        ? { technicalCompanyId: user.companyId }
        : {}),
      ...(user?.role === UserRole.PRODUCER_OPERATOR && user.companyId
        ? { producerCompanyId: user.companyId }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const contractWhere: Prisma.ContractWhereInput = {
      ...(franchiseIds ? { franchiseId: { in: franchiseIds } } : {}),
      ...(user?.role === UserRole.PRODUCER_OPERATOR && user.companyId
        ? { producerCompanyId: user.companyId }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [divergenceByStatus, approvalsByStatus, technicalVisitsByStatus, contractsByStatus, agedOpenDivergences, ledgerEvents] =
      await Promise.all([
        this.prisma.divergence.groupBy({
          by: ['status'],
          where: divergenceWhere,
          _count: { _all: true },
        }),
        this.prisma.approval.groupBy({
          by: ['status'],
          where: approvalWhere,
          _count: { _all: true },
        }),
        this.prisma.technicalVisit.groupBy({
          by: ['status'],
          where: technicalVisitWhere,
          _count: { _all: true },
        }),
        this.prisma.contract.groupBy({
          by: ['status'],
          where: contractWhere,
          _count: { _all: true },
        }),
        this.prisma.divergence.count({
          where: {
            ...divergenceWhere,
            status: {
              in: [DivergenceStatus.OPEN, DivergenceStatus.UNDER_REVIEW],
            },
            detectedAt: { lt: agingCutoff },
          },
        }),
        this.prisma.ledgerEvent.count({
          where: dateFilter ? { createdAt: dateFilter } : undefined,
        }),
      ]);

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
        franchiseId: query.franchiseId ?? null,
        territoryId: query.territoryId ?? null,
        agingDays,
      },
      divergences: {
        byStatus: this.toGroupCountMap(divergenceByStatus, 'status'),
        agedOpenCount: agedOpenDivergences,
      },
      approvals: {
        byStatus: this.toGroupCountMap(approvalsByStatus, 'status'),
      },
      technicalVisits: {
        byStatus: this.toGroupCountMap(technicalVisitsByStatus, 'status'),
      },
      contracts: {
        byStatus: this.toGroupCountMap(contractsByStatus, 'status'),
      },
      ledger: {
        eventCount: ledgerEvents,
      },
    };
  }

  async getMasterSummary(query: ReportsQueryDto, user?: AuthenticatedUser) {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);
    const scopedOrganizationId = this.resolveScopedOrganizationId(user, query.organizationId);

    const operationalEventWhere: Prisma.OperationalEventWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(dateFilter ? { occurredAt: dateFilter } : {}),
    };

    const evidenceWhere: Prisma.EventEvidenceWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const settlementWhere: Prisma.FinancialSettlementWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const commissionWhere: Prisma.FinancialCommissionWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [eventsByType, eventsByStatus, eventsByRisk, evidenceByType, settlementsByStatus, commissionsByStatus] =
      await Promise.all([
        this.prisma.operationalEvent.groupBy({
          by: ['eventType'],
          where: operationalEventWhere,
          _count: { _all: true },
        }),
        this.prisma.operationalEvent.groupBy({
          by: ['status'],
          where: operationalEventWhere,
          _count: { _all: true },
        }),
        this.prisma.operationalEvent.groupBy({
          by: ['riskLevel'],
          where: operationalEventWhere,
          _count: { _all: true },
        }),
        this.prisma.eventEvidence.groupBy({
          by: ['evidenceType'],
          where: evidenceWhere,
          _count: { _all: true },
        }),
        this.prisma.financialSettlement.groupBy({
          by: ['settlementStatus'],
          where: settlementWhere,
          _count: { _all: true },
        }),
        this.prisma.financialCommission.groupBy({
          by: ['status'],
          where: commissionWhere,
          _count: { _all: true },
        }),
      ]);

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
        organizationId: scopedOrganizationId ?? null,
        franchiseId: query.franchiseId ?? null,
        territoryId: query.territoryId ?? null,
      },
      events: {
        byType: this.toGroupCountMap(eventsByType, 'eventType'),
        byStatus: this.toGroupCountMap(eventsByStatus, 'status'),
        byRisk: this.toGroupCountMap(eventsByRisk, 'riskLevel'),
      },
      evidences: {
        byType: this.toGroupCountMap(evidenceByType, 'evidenceType'),
      },
      settlements: {
        byStatus: this.toGroupCountMap(settlementsByStatus, 'settlementStatus'),
      },
      commissions: {
        byStatus: this.toGroupCountMap(commissionsByStatus, 'status'),
      },
    };
  }

  async getFinancialSummary(query: ReportsQueryDto, user?: AuthenticatedUser) {
    const dateFilter = this.buildDateFilter(query.startDate, query.endDate);
    const scopedOrganizationId = this.resolveScopedOrganizationId(user, query.organizationId);

    const settlementWhere: Prisma.FinancialSettlementWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(user?.role === UserRole.SUPPLIER_OPERATOR && user.companyId
        ? { commissions: { some: { beneficiaryCompanyId: user.companyId } } }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const commissionWhere: Prisma.FinancialCommissionWhereInput = {
      ...(scopedOrganizationId ? { organizationId: scopedOrganizationId } : {}),
      ...(user?.role === UserRole.SUPPLIER_OPERATOR && user.companyId
        ? { beneficiaryCompanyId: user.companyId }
        : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    };

    const [settlementTotals, settlementByStatus, commissionTotals, commissionByStatus] = await Promise.all([
      this.prisma.financialSettlement.aggregate({
        where: settlementWhere,
        _sum: {
          grossAmount: true,
          retainedAmount: true,
          releasedAmount: true,
        },
      }),
      this.prisma.financialSettlement.groupBy({
        by: ['settlementStatus'],
        where: settlementWhere,
        _count: { _all: true },
      }),
      this.prisma.financialCommission.aggregate({
        where: commissionWhere,
        _sum: {
          amount: true,
        },
      }),
      this.prisma.financialCommission.groupBy({
        by: ['status'],
        where: commissionWhere,
        _count: { _all: true },
      }),
    ]);

    const pendingSettlementCount = settlementByStatus.find(
      (row) => row.settlementStatus === SettlementStatus.PENDING,
    )?._count._all;
    const pendingCommissionCount = commissionByStatus.find(
      (row) => row.status === CommissionStatus.PENDING,
    )?._count._all;

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        startDate: query.startDate ?? null,
        endDate: query.endDate ?? null,
        organizationId: scopedOrganizationId ?? null,
      },
      settlements: {
        byStatus: this.toGroupCountMap(settlementByStatus, 'settlementStatus'),
        totals: {
          grossAmount: this.toNumber(settlementTotals._sum.grossAmount),
          retainedAmount: this.toNumber(settlementTotals._sum.retainedAmount),
          releasedAmount: this.toNumber(settlementTotals._sum.releasedAmount),
        },
        pendingCount: pendingSettlementCount ?? 0,
      },
      commissions: {
        byStatus: this.toGroupCountMap(commissionByStatus, 'status'),
        totals: {
          amount: this.toNumber(commissionTotals._sum.amount),
        },
        pendingCount: pendingCommissionCount ?? 0,
      },
    };
  }

  private buildDateFilter(startDate?: string, endDate?: string): Prisma.DateTimeFilter | undefined {
    if (!startDate && !endDate) {
      return undefined;
    }

    const filter: Prisma.DateTimeFilter = {};

    if (startDate) {
      filter.gte = new Date(startDate);
    }

    if (endDate) {
      const date = new Date(endDate);
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        date.setHours(23, 59, 59, 999);
      }
      filter.lte = date;
    }

    if (filter.gte && filter.lte && filter.lte < filter.gte) {
      throw new BadRequestException('endDate must be greater than or equal to startDate.');
    }

    return filter;
  }

  private toGroupCountMap<T extends string>(
    rows: Array<{ _count: { _all: number } } & Record<string, unknown>>,
    field: string,
  ): Record<T, number> {
    return rows.reduce(
      (acc, row) => {
        const key = String(row[field]) as T;
        acc[key] = row._count._all;
        return acc;
      },
      {} as Record<T, number>,
    );
  }

  private toNumber(value: Prisma.Decimal | null | undefined): number {
    if (!value) {
      return 0;
    }
    return Number(value.toString());
  }

  private async resolveScopedFranchiseIds(
    user: AuthenticatedUser | undefined,
    requestedFranchiseId?: string,
  ): Promise<string[] | undefined> {
    if (!user || user.role === UserRole.PLATFORM_ADMIN) {
      return requestedFranchiseId ? [requestedFranchiseId] : undefined;
    }

    if (
      (user.role === UserRole.FRANCHISE_MANAGER || user.role === UserRole.FRANCHISE_OPERATOR) &&
      user.companyId
    ) {
      const franchises = await this.prisma.franchise.findMany({
        where: {
          companyId: user.companyId,
          ...(requestedFranchiseId ? { id: requestedFranchiseId } : {}),
        },
        select: { id: true },
      });
      return franchises.map((franchise) => franchise.id);
    }

    return requestedFranchiseId ? [requestedFranchiseId] : undefined;
  }

  private resolveScopedOrganizationId(
    user: AuthenticatedUser | undefined,
    requestedOrganizationId?: string,
  ): string | undefined {
    if (!user || user.role === UserRole.PLATFORM_ADMIN) {
      return requestedOrganizationId;
    }

    return user.companyId ?? requestedOrganizationId;
  }
}
