import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DivergenceStatus,
  OperationalEventStatus,
  OperationalRiskLevel,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateDivergenceDto } from './dto/create-divergence.dto';
import { ResolveDivergenceDto } from './dto/resolve-divergence.dto';
import { DivergencesRepository } from './divergences.repository';

@Injectable()
export class DivergencesService {
  constructor(
    private readonly divergencesRepository: DivergencesRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const divergences = await this.divergencesRepository.findMany();
    return user ? this.authorizationScopeService.filterDivergences(user, divergences) : divergences;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const divergence = await this.divergencesRepository.findById(id);
    if (!divergence) {
      throw new NotFoundException('Divergence not found.');
    }
    if (user && this.authorizationScopeService.filterDivergences(user, [divergence]).length === 0) {
      throw new NotFoundException('Divergence not found.');
    }
    return divergence;
  }

  async create(dto: CreateDivergenceDto, user?: AuthenticatedUser) {
    await this.assertReporter(dto.reporterUserId);
    await this.assertOwnerCompany(dto.ownerCompanyId);
    const contract = await this.assertContract(dto.contractId);
    const technicalVisit = await this.assertTechnicalVisit(dto.technicalVisitId);

    if (user) {
      const scopedCandidate = {
        ownerCompanyId: dto.ownerCompanyId ?? null,
        contract,
        technicalVisit,
      };
      if (this.authorizationScopeService.filterDivergences(user, [scopedCandidate]).length === 0) {
        throw new NotFoundException('Divergence not found.');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const divergence = await tx.divergence.create({
        data: {
          code: this.generateCode(),
          entityType: dto.entityType.trim().toUpperCase(),
          entityId: dto.entityId.trim(),
          severity: dto.severity,
          description: dto.description.trim(),
          status: DivergenceStatus.OPEN,
          reporterUser: dto.reporterUserId ? { connect: { id: dto.reporterUserId } } : undefined,
          ownerCompany: dto.ownerCompanyId ? { connect: { id: dto.ownerCompanyId } } : undefined,
          contract: dto.contractId ? { connect: { id: dto.contractId } } : undefined,
          technicalVisit: dto.technicalVisitId ? { connect: { id: dto.technicalVisitId } } : undefined,
        },
        include: {
          reporterUser: true,
          ownerCompany: true,
          contract: true,
          technicalVisit: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'DIVERGENCE',
        entityId: divergence.id,
        eventType: 'DIVERGENCE_OPENED',
        metadata: {
          code: divergence.code,
          severity: divergence.severity,
          linkedEntityType: divergence.entityType,
          linkedEntityId: divergence.entityId,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'DIVERGENCE',
          entityId: divergence.id,
          action: 'DIVERGENCE_CREATED',
          actorUserId: dto.reporterUserId,
          payload: {
            code: divergence.code,
            severity: divergence.severity,
            entityType: divergence.entityType,
            entityId: divergence.entityId,
          },
        },
      });

      if (divergence.ownerCompanyId) {
        await tx.operationalEvent.create({
          data: {
            organization: { connect: { id: divergence.ownerCompanyId } },
            aggregateType: 'DIVERGENCE',
            aggregateId: divergence.id,
            eventType: 'DIVERGENCE_OPENED',
            previousState: null,
            nextState: divergence.status,
            triggeredByUser: dto.reporterUserId ? { connect: { id: dto.reporterUserId } } : undefined,
            riskLevel: OperationalRiskLevel.HIGH,
            evidenceRequired: false,
            status: OperationalEventStatus.READY,
            payload: {
              code: divergence.code,
              severity: divergence.severity,
              entityType: divergence.entityType,
              entityId: divergence.entityId,
            },
          },
        });
      }

      return divergence;
    });
  }

  async resolve(id: string, dto: ResolveDivergenceDto, user?: AuthenticatedUser) {
    const current = await this.findById(id, user);
    if (current.status === DivergenceStatus.RESOLVED && dto.status !== DivergenceStatus.RESOLVED) {
      throw new BadRequestException('Resolved divergence can only remain resolved.');
    }

    return this.prisma.$transaction(async (tx) => {
      const resolvedAt = dto.status === DivergenceStatus.RESOLVED ? new Date() : null;
      const updated = await tx.divergence.update({
        where: { id },
        data: {
          status: dto.status,
          resolvedAt,
          resolutionNotes: dto.resolutionNotes?.trim() ?? null,
        },
        include: {
          reporterUser: true,
          ownerCompany: true,
          contract: true,
          technicalVisit: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'DIVERGENCE',
        entityId: updated.id,
        eventType: this.resolveEventType(updated.status),
        metadata: {
          previousStatus: current.status,
          status: updated.status,
          resolvedAt: updated.resolvedAt?.toISOString() ?? null,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'DIVERGENCE',
          entityId: updated.id,
          action: 'DIVERGENCE_STATUS_UPDATED',
          actorUserId: dto.actorUserId,
          payload: {
            previousStatus: current.status,
            status: updated.status,
            resolvedAt: updated.resolvedAt?.toISOString() ?? null,
          },
        },
      });

      if (updated.ownerCompanyId) {
        await tx.operationalEvent.create({
          data: {
            organization: { connect: { id: updated.ownerCompanyId } },
            aggregateType: 'DIVERGENCE',
            aggregateId: updated.id,
            eventType: this.resolveEventType(updated.status),
            previousState: current.status,
            nextState: updated.status,
            triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
            riskLevel: OperationalRiskLevel.HIGH,
            evidenceRequired: false,
            status: OperationalEventStatus.READY,
            payload: {
              resolvedAt: updated.resolvedAt?.toISOString() ?? null,
            },
          },
        });
      }

      return updated;
    });
  }

  private async assertReporter(userId?: string): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException('Reporter user not found or inactive.');
    }
  }

  private async assertOwnerCompany(companyId?: string): Promise<void> {
    if (!companyId) return;
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Owner company not found or inactive.');
    }
  }

  private async assertContract(contractId?: string) {
    if (!contractId) return null;
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: {
        id: true,
        producerCompanyId: true,
        franchise: {
          select: {
            companyId: true,
          },
        },
      },
    });
    if (!contract) {
      throw new NotFoundException('Contract not found.');
    }
    return contract;
  }

  private async assertTechnicalVisit(technicalVisitId?: string) {
    if (!technicalVisitId) return null;
    const visit = await this.prisma.technicalVisit.findUnique({
      where: { id: technicalVisitId },
      select: {
        id: true,
        technicalCompanyId: true,
        producerCompanyId: true,
        franchise: {
          select: {
            companyId: true,
          },
        },
      },
    });
    if (!visit) {
      throw new NotFoundException('Technical visit not found.');
    }
    return visit;
  }

  private generateCode(): string {
    const suffix = Math.floor(Math.random() * 1_000_000)
      .toString()
      .padStart(6, '0');
    return `DIV-${suffix}`;
  }

  private resolveEventType(status: DivergenceStatus): string {
    switch (status) {
      case DivergenceStatus.RESOLVED:
        return 'DIVERGENCE_RESOLVED';
      case DivergenceStatus.UNDER_REVIEW:
        return 'DIVERGENCE_UNDER_REVIEW';
      case DivergenceStatus.APPROVED:
        return 'DIVERGENCE_APPROVED';
      case DivergenceStatus.REJECTED:
        return 'DIVERGENCE_REJECTED';
      case DivergenceStatus.OPEN:
      default:
        return 'DIVERGENCE_REOPENED';
    }
  }
}
