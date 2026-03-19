import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CommissionsRepository } from './commissions.repository';
import { CreateCommissionDto } from './dto/create-commission.dto';
import { UpdateCommissionStatusDto } from './dto/update-commission-status.dto';

@Injectable()
export class CommissionsService {
  constructor(
    private readonly commissionsRepository: CommissionsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const commissions = await this.commissionsRepository.findMany();
    return user ? this.authorizationScopeService.filterCommissions(user, commissions) : commissions;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const commission = await this.commissionsRepository.findById(id);
    if (!commission) {
      throw new NotFoundException('Commission not found.');
    }
    if (user && this.authorizationScopeService.filterCommissions(user, [commission]).length === 0) {
      throw new NotFoundException('Commission not found.');
    }
    return commission;
  }

  async create(dto: CreateCommissionDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertOrganizationScope(user, dto.organizationId);
    }
    await this.assertActiveCompany(dto.organizationId);
    await this.assertActiveCompany(dto.beneficiaryCompanyId);
    await this.assertSettlement(dto.settlementId, dto.organizationId);

    return this.prisma.$transaction(async (tx) => {
      const commission = await tx.financialCommission.create({
        data: {
          organizationId: dto.organizationId,
          settlement: { connect: { id: dto.settlementId } },
          beneficiaryCompany: { connect: { id: dto.beneficiaryCompanyId } },
          commissionType: dto.commissionType.trim().toUpperCase(),
          percentage: new Prisma.Decimal(dto.percentage.toFixed(4)),
          amount: new Prisma.Decimal(dto.amount.toFixed(2)),
        },
        include: {
          settlement: true,
          beneficiaryCompany: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'COMMISSION',
        entityId: commission.id,
        eventType: 'COMMISSION_CREATED',
        metadata: {
          settlementId: commission.settlementId,
          beneficiaryCompanyId: commission.beneficiaryCompanyId,
          amount: commission.amount.toString(),
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'COMMISSION',
          entityId: commission.id,
          action: 'COMMISSION_CREATED',
          payload: {
            settlementId: commission.settlementId,
            beneficiaryCompanyId: commission.beneficiaryCompanyId,
          },
        },
      });

      return commission;
    });
  }

  async updateStatus(id: string, dto: UpdateCommissionStatusDto, user?: AuthenticatedUser) {
    const commission = await this.findById(id, user);
    await this.assertOptionalActiveUser(dto.actorUserId);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.financialCommission.update({
        where: { id: commission.id },
        data: { status: dto.status },
        include: {
          settlement: true,
          beneficiaryCompany: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'COMMISSION',
        entityId: updated.id,
        eventType: `COMMISSION_${updated.status}`,
        metadata: {
          settlementId: updated.settlementId,
          notes: dto.notes?.trim() ?? null,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'COMMISSION',
          entityId: updated.id,
          action: 'COMMISSION_STATUS_UPDATED',
          actorUserId: dto.actorUserId,
          payload: {
            previousStatus: commission.status,
            status: updated.status,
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

  private async assertSettlement(settlementId: string, organizationId: string) {
    const settlement = await this.prisma.financialSettlement.findUnique({
      where: { id: settlementId },
      select: { id: true, organizationId: true },
    });
    if (!settlement || settlement.organizationId !== organizationId) {
      throw new NotFoundException('Settlement not found for this company.');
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
}
