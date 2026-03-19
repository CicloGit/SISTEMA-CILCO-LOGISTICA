import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompanyType,
  OperationalEventStatus,
  OperationalRiskLevel,
  Prisma,
  TechnicalVisitStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { TerritoriesRepository } from '../territories/territories.repository';
import { CompleteTechnicalVisitDto } from './dto/complete-technical-visit.dto';
import { CreateTechnicalVisitDto } from './dto/create-technical-visit.dto';
import { StartTechnicalVisitDto } from './dto/start-technical-visit.dto';
import { TechnicalRepository } from './technical.repository';

@Injectable()
export class TechnicalService {
  constructor(
    private readonly technicalRepository: TechnicalRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly territoriesRepository: TerritoriesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findVisits(user?: AuthenticatedUser) {
    const visits = await this.technicalRepository.findVisits();
    return user ? this.authorizationScopeService.filterTechnicalVisits(user, visits) : visits;
  }

  async findVisitById(id: string, user?: AuthenticatedUser) {
    const visit = await this.technicalRepository.findVisitById(id);
    if (!visit) {
      throw new NotFoundException('Technical visit not found.');
    }
    if (user && this.authorizationScopeService.filterTechnicalVisits(user, [visit]).length === 0) {
      throw new NotFoundException('Technical visit not found.');
    }
    return visit;
  }

  async createVisit(dto: CreateTechnicalVisitDto, user?: AuthenticatedUser) {
    if (user) {
      if (user.role === 'TECHNICIAN') {
        await this.authorizationScopeService.assertTechnicalCompanyScope(user, dto.technicalCompanyId);
      }
      if (user.role === 'PRODUCER_OPERATOR') {
        await this.authorizationScopeService.assertProducerCompanyScope(user, dto.producerCompanyId);
      }
      if (dto.franchiseId) {
        await this.authorizationScopeService.assertFranchiseScope(user, dto.franchiseId);
      }
    }
    await this.assertCompanyType(dto.technicalCompanyId, CompanyType.TECNICO, 'Technical company');
    await this.assertCompanyType(dto.producerCompanyId, CompanyType.PRODUTOR, 'Producer company');
    await this.assertTerritoryAndFranchiseContext(dto.territoryId, dto.franchiseId);

    const visit = await this.technicalRepository.createVisit({
      technicalCompany: { connect: { id: dto.technicalCompanyId } },
      producerCompany: { connect: { id: dto.producerCompanyId } },
      franchise: dto.franchiseId ? { connect: { id: dto.franchiseId } } : undefined,
      territory: dto.territoryId ? { connect: { id: dto.territoryId } } : undefined,
      scheduledAt: new Date(dto.scheduledAt),
      summary: dto.summary?.trim(),
      checklist: dto.checklist as Prisma.InputJsonValue | undefined,
      evidence: dto.evidence as Prisma.InputJsonValue | undefined,
      status: TechnicalVisitStatus.SCHEDULED,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TECHNICAL_VISIT',
        entityId: visit.id,
        action: 'TECHNICAL_VISIT_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          technicalCompanyId: visit.technicalCompanyId,
          producerCompanyId: visit.producerCompanyId,
          territoryId: visit.territoryId,
          franchiseId: visit.franchiseId,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: visit.technicalCompanyId } },
        aggregateType: 'TECHNICAL_VISIT',
        aggregateId: visit.id,
        eventType: 'TECHNICAL_VISIT_CREATED',
        previousState: null,
        nextState: visit.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.MEDIUM,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          producerCompanyId: visit.producerCompanyId,
          territoryId: visit.territoryId,
          franchiseId: visit.franchiseId,
        },
      },
    });

    return visit;
  }

  async startVisit(id: string, dto: StartTechnicalVisitDto, user?: AuthenticatedUser) {
    const visit = await this.findVisitById(id, user);
    if (visit.status !== TechnicalVisitStatus.SCHEDULED) {
      throw new BadRequestException('Only scheduled visits can be started.');
    }

    const updated = await this.technicalRepository.updateVisitStatus(id, TechnicalVisitStatus.IN_PROGRESS, {
      startedAt: dto.startedAt ? new Date(dto.startedAt) : new Date(),
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TECHNICAL_VISIT',
        entityId: updated.id,
        action: 'TECHNICAL_VISIT_STARTED',
        actorUserId: dto.actorUserId,
        payload: {
          startedAt: updated.startedAt?.toISOString() ?? null,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: updated.technicalCompanyId } },
        aggregateType: 'TECHNICAL_VISIT',
        aggregateId: updated.id,
        eventType: 'TECHNICAL_VISIT_STARTED',
        previousState: visit.status,
        nextState: updated.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.MEDIUM,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          startedAt: updated.startedAt?.toISOString() ?? null,
        },
      },
    });

    return updated;
  }

  async completeVisit(id: string, dto: CompleteTechnicalVisitDto, user?: AuthenticatedUser) {
    const visit = await this.findVisitById(id, user);
    const completableStatuses: TechnicalVisitStatus[] = [
      TechnicalVisitStatus.SCHEDULED,
      TechnicalVisitStatus.IN_PROGRESS,
    ];
    if (!completableStatuses.includes(visit.status)) {
      throw new BadRequestException('Only scheduled or in-progress visits can be completed.');
    }

    const updated = await this.technicalRepository.updateVisitStatus(id, TechnicalVisitStatus.COMPLETED, {
      completedAt: dto.completedAt ? new Date(dto.completedAt) : new Date(),
      summary: dto.summary?.trim(),
      checklist: dto.checklist as Prisma.InputJsonValue | undefined,
      evidence: dto.evidence as Prisma.InputJsonValue | undefined,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'TECHNICAL_VISIT',
        entityId: updated.id,
        action: 'TECHNICAL_VISIT_COMPLETED',
        actorUserId: dto.actorUserId,
        payload: {
          completedAt: updated.completedAt?.toISOString() ?? null,
          summary: updated.summary ?? null,
        },
      },
    });

    const evidenceRequired = !dto.evidence;
    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: updated.technicalCompanyId } },
        aggregateType: 'TECHNICAL_VISIT',
        aggregateId: updated.id,
        eventType: 'TECHNICAL_VISIT_COMPLETED',
        previousState: visit.status,
        nextState: updated.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.HIGH,
        evidenceRequired,
        status: evidenceRequired ? OperationalEventStatus.EVIDENCE_PENDING : OperationalEventStatus.READY,
        payload: {
          completedAt: updated.completedAt?.toISOString() ?? null,
          summary: updated.summary ?? null,
        },
      },
    });

    return updated;
  }

  private async assertCompanyType(companyId: string, type: CompanyType, label: string): Promise<void> {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, type: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException(`${label} not found or inactive.`);
    }
    if (company.type !== type) {
      throw new BadRequestException(`${label} must be of type ${type}.`);
    }
  }

  private async assertTerritoryAndFranchiseContext(
    territoryId?: string,
    franchiseId?: string,
  ): Promise<void> {
    if (territoryId) {
      const territory = await this.prisma.territory.findUnique({
        where: { id: territoryId },
        select: { id: true, active: true },
      });
      if (!territory || !territory.active) {
        throw new NotFoundException('Territory not found or inactive.');
      }
    }

    if (franchiseId) {
      const franchise = await this.prisma.franchise.findUnique({
        where: { id: franchiseId },
        select: { id: true, active: true },
      });
      if (!franchise || !franchise.active) {
        throw new NotFoundException('Franchise not found or inactive.');
      }
    }

    if (territoryId && franchiseId) {
      const assignment = await this.territoriesRepository.findAssignmentByTerritoryAndFranchise(
        territoryId,
        franchiseId,
      );
      if (!assignment) {
        throw new BadRequestException('Franchise is not assigned to the provided territory.');
      }
    }
  }
}
