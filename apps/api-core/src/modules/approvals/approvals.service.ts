import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalEntityType,
  ApprovalStatus,
  ContractStatus,
  DivergenceStatus,
  OperationalEventStatus,
  OperationalRiskLevel,
  Prisma,
  TechnicalVisitStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateApprovalDto } from './dto/create-approval.dto';
import { DecideApprovalDto } from './dto/decide-approval.dto';
import { ApprovalsRepository } from './approvals.repository';

export function assertApprovalDecisionStatusOrThrow(status: ApprovalStatus): void {
  if (status === ApprovalStatus.PENDING) {
    throw new BadRequestException('PENDING is not a valid decision status.');
  }
}

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly approvalsRepository: ApprovalsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const approvals = await this.approvalsRepository.findMany();
    return user ? this.authorizationScopeService.filterApprovals(user, approvals) : approvals;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const approval = await this.approvalsRepository.findById(id);
    if (!approval) {
      throw new NotFoundException('Approval not found.');
    }
    if (user && this.authorizationScopeService.filterApprovals(user, [approval]).length === 0) {
      throw new NotFoundException('Approval not found.');
    }
    return approval;
  }

  async create(dto: CreateApprovalDto, user?: AuthenticatedUser) {
    const entityId = dto.entityId.trim();
    if (user) {
      await this.assertApprovalEntityScope(user, dto.entityType, entityId);
    }
    await this.assertEntityExists(dto.entityType, entityId);
    await this.assertActiveUser(dto.requestedByUserId, 'Requester user');

    const existingPending = await this.approvalsRepository.findPendingByEntity(dto.entityType, entityId);
    if (existingPending) {
      throw new ConflictException('There is already a pending approval for this entity.');
    }

    return this.prisma.$transaction(async (tx) => {
      const approval = await tx.approval.create({
        data: {
          entityType: dto.entityType,
          entityId,
          status: ApprovalStatus.PENDING,
          comments: dto.comments?.trim(),
          payload: dto.payload as Prisma.InputJsonValue | undefined,
          requestedByUser: dto.requestedByUserId ? { connect: { id: dto.requestedByUserId } } : undefined,
          ...this.buildApprovalEntityLinks(dto.entityType, entityId),
        },
        include: {
          contract: true,
          divergence: true,
          technicalVisit: true,
          requestedByUser: true,
          decidedByUser: true,
        },
      });

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'APPROVAL',
        entityId: approval.id,
        eventType: 'APPROVAL_REQUESTED',
        metadata: {
          targetEntityType: approval.entityType,
          targetEntityId: approval.entityId,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'APPROVAL',
          entityId: approval.id,
          action: 'APPROVAL_REQUESTED',
          actorUserId: dto.requestedByUserId,
          payload: {
            targetEntityType: approval.entityType,
            targetEntityId: approval.entityId,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: {
            connect: {
              id: await this.resolveOperationalOrganizationId(tx, approval.entityType, approval.entityId),
            },
          },
          aggregateType: 'APPROVAL',
          aggregateId: approval.id,
          eventType: 'APPROVAL_REQUESTED',
          previousState: null,
          nextState: approval.status,
          triggeredByUser: dto.requestedByUserId ? { connect: { id: dto.requestedByUserId } } : undefined,
          riskLevel: OperationalRiskLevel.HIGH,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            targetEntityType: approval.entityType,
            targetEntityId: approval.entityId,
          },
        },
      });

      return approval;
    });
  }

  async decide(id: string, dto: DecideApprovalDto, user?: AuthenticatedUser) {
    assertApprovalDecisionStatusOrThrow(dto.status);

    const current = await this.findById(id, user);
    if (current.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException('Only pending approvals can be decided.');
    }

    await this.assertActiveUser(dto.decidedByUserId, 'Decision user');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.approval.update({
        where: { id: current.id },
        data: {
          status: dto.status,
          comments: dto.comments === undefined ? current.comments : dto.comments.trim(),
          decidedAt: new Date(),
          decidedByUser: dto.decidedByUserId ? { connect: { id: dto.decidedByUserId } } : undefined,
        },
        include: {
          contract: true,
          divergence: true,
          technicalVisit: true,
          requestedByUser: true,
          decidedByUser: true,
        },
      });

      await this.applyDecisionEffects(tx, updated, dto);

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'APPROVAL',
        entityId: updated.id,
        eventType: `APPROVAL_${updated.status}`,
        metadata: {
          targetEntityType: updated.entityType,
          targetEntityId: updated.entityId,
          decidedByUserId: updated.decidedByUserId,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'APPROVAL',
          entityId: updated.id,
          action: 'APPROVAL_DECIDED',
          actorUserId: updated.decidedByUserId ?? dto.decidedByUserId,
          payload: {
            previousStatus: current.status,
            status: updated.status,
            targetEntityType: updated.entityType,
            targetEntityId: updated.entityId,
            comments: updated.comments ?? null,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: {
            connect: {
              id: await this.resolveOperationalOrganizationId(tx, updated.entityType, updated.entityId),
            },
          },
          aggregateType: 'APPROVAL',
          aggregateId: updated.id,
          eventType: `APPROVAL_${updated.status}`,
          previousState: current.status,
          nextState: updated.status,
          triggeredByUser:
            updated.decidedByUserId ?? dto.decidedByUserId
              ? { connect: { id: updated.decidedByUserId ?? dto.decidedByUserId! } }
              : undefined,
          riskLevel: OperationalRiskLevel.HIGH,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            targetEntityType: updated.entityType,
            targetEntityId: updated.entityId,
            comments: updated.comments ?? null,
          },
        },
      });

      return updated;
    });
  }

  private async resolveOperationalOrganizationId(
    tx: Prisma.TransactionClient,
    entityType: ApprovalEntityType,
    entityId: string,
  ): Promise<string> {
    if (entityType === ApprovalEntityType.CONTRACT) {
      const contract = await tx.contract.findUnique({
        where: { id: entityId },
        select: {
          supplierCompanyId: true,
          producerCompanyId: true,
          franchise: { select: { companyId: true } },
        },
      });
      if (!contract) {
        throw new NotFoundException('Contract not found for approval event.');
      }
      return contract.supplierCompanyId ?? contract.producerCompanyId ?? contract.franchise.companyId;
    }

    if (entityType === ApprovalEntityType.DIVERGENCE) {
      const divergence = await tx.divergence.findUnique({
        where: { id: entityId },
        select: { ownerCompanyId: true },
      });
      if (!divergence) {
        throw new NotFoundException('Divergence not found for approval event.');
      }
      if (divergence.ownerCompanyId) {
        return divergence.ownerCompanyId;
      }
    }

    if (entityType === ApprovalEntityType.TECHNICAL_VISIT) {
      const technicalVisit = await tx.technicalVisit.findUnique({
        where: { id: entityId },
        select: { technicalCompanyId: true, producerCompanyId: true },
      });
      if (!technicalVisit) {
        throw new NotFoundException('Technical visit not found for approval event.');
      }
      return technicalVisit.technicalCompanyId ?? technicalVisit.producerCompanyId;
    }

    const fallback = await tx.user.findFirst({
      where: { isActive: true, companyId: { not: null } },
      select: { companyId: true },
    });
    if (!fallback?.companyId) {
      throw new NotFoundException('No active company available for approval event.');
    }
    return fallback.companyId;
  }

  private async applyDecisionEffects(
    tx: Prisma.TransactionClient,
    approval: {
      id: string;
      entityType: ApprovalEntityType;
      entityId: string;
      status: ApprovalStatus;
      decidedByUserId: string | null;
      contractId: string | null;
      divergenceId: string | null;
      technicalVisitId: string | null;
      comments: string | null;
    },
    dto: DecideApprovalDto,
  ) {
    if (approval.status === ApprovalStatus.CANCELLED) {
      return;
    }

    if (approval.entityType === ApprovalEntityType.CONTRACT) {
      await this.applyContractDecision(tx, approval, dto);
      return;
    }

    if (approval.entityType === ApprovalEntityType.DIVERGENCE) {
      await this.applyDivergenceDecision(tx, approval, dto);
      return;
    }

    if (approval.entityType === ApprovalEntityType.TECHNICAL_VISIT) {
      await this.applyTechnicalVisitDecision(tx, approval, dto);
    }
  }

  private async applyContractDecision(
    tx: Prisma.TransactionClient,
    approval: {
      id: string;
      entityId: string;
      status: ApprovalStatus;
      decidedByUserId: string | null;
      contractId: string | null;
      comments: string | null;
    },
    dto: DecideApprovalDto,
  ) {
    const contractId = approval.contractId ?? approval.entityId;
    const contract = await tx.contract.findUnique({
      where: { id: contractId },
      select: { id: true, status: true },
    });
    if (!contract) {
      throw new NotFoundException('Contract not found for approval.');
    }

    let nextStatus: ContractStatus | null = null;
    if (approval.status === ApprovalStatus.APPROVED) {
      nextStatus = ContractStatus.ACTIVE;
    } else if (approval.status === ApprovalStatus.REJECTED) {
      nextStatus = ContractStatus.REJECTED;
    }

    if (!nextStatus || contract.status === nextStatus) {
      return;
    }

    await tx.contract.update({
      where: { id: contract.id },
      data: { status: nextStatus },
    });

    await this.ledgerWriterService.appendEventInTransaction(tx, {
      entityType: 'CONTRACT',
      entityId: contract.id,
      eventType: nextStatus === ContractStatus.ACTIVE ? 'CONTRACT_APPROVED' : 'CONTRACT_REJECTED',
      metadata: {
        approvalId: approval.id,
      },
    });

    await tx.auditEvent.create({
      data: {
        entityType: 'CONTRACT',
        entityId: contract.id,
        action: 'CONTRACT_STATUS_UPDATED_BY_APPROVAL',
        actorUserId: approval.decidedByUserId ?? dto.decidedByUserId,
        payload: {
          status: nextStatus,
          approvalId: approval.id,
          notes: approval.comments,
        },
      },
    });
  }

  private async applyDivergenceDecision(
    tx: Prisma.TransactionClient,
    approval: {
      id: string;
      entityId: string;
      status: ApprovalStatus;
      decidedByUserId: string | null;
      divergenceId: string | null;
      comments: string | null;
    },
    dto: DecideApprovalDto,
  ) {
    const divergenceId = approval.divergenceId ?? approval.entityId;
    const divergence = await tx.divergence.findUnique({
      where: { id: divergenceId },
      select: { id: true, status: true },
    });
    if (!divergence) {
      throw new NotFoundException('Divergence not found for approval.');
    }

    let nextStatus: DivergenceStatus | null = null;
    if (approval.status === ApprovalStatus.APPROVED) {
      nextStatus = DivergenceStatus.APPROVED;
    } else if (approval.status === ApprovalStatus.REJECTED) {
      nextStatus = DivergenceStatus.REJECTED;
    }

    if (!nextStatus || divergence.status === nextStatus) {
      return;
    }

    await tx.divergence.update({
      where: { id: divergence.id },
      data: {
        status: nextStatus,
        resolvedAt: new Date(),
        resolutionNotes: approval.comments,
      },
    });

    await this.ledgerWriterService.appendEventInTransaction(tx, {
      entityType: 'DIVERGENCE',
      entityId: divergence.id,
      eventType: nextStatus === DivergenceStatus.APPROVED ? 'DIVERGENCE_APPROVED' : 'DIVERGENCE_REJECTED',
      metadata: {
        approvalId: approval.id,
      },
    });

    await tx.auditEvent.create({
      data: {
        entityType: 'DIVERGENCE',
        entityId: divergence.id,
        action: 'DIVERGENCE_STATUS_UPDATED_BY_APPROVAL',
        actorUserId: approval.decidedByUserId ?? dto.decidedByUserId,
        payload: {
          status: nextStatus,
          approvalId: approval.id,
          notes: approval.comments,
        },
      },
    });
  }

  private async applyTechnicalVisitDecision(
    tx: Prisma.TransactionClient,
    approval: {
      id: string;
      entityId: string;
      status: ApprovalStatus;
      decidedByUserId: string | null;
      technicalVisitId: string | null;
      comments: string | null;
    },
    dto: DecideApprovalDto,
  ) {
    const technicalVisitId = approval.technicalVisitId ?? approval.entityId;
    const technicalVisit = await tx.technicalVisit.findUnique({
      where: { id: technicalVisitId },
      select: { id: true, status: true, completedAt: true },
    });
    if (!technicalVisit) {
      throw new NotFoundException('Technical visit not found for approval.');
    }

    let nextStatus: TechnicalVisitStatus | null = null;
    if (approval.status === ApprovalStatus.APPROVED) {
      nextStatus = TechnicalVisitStatus.COMPLETED;
    } else if (approval.status === ApprovalStatus.REJECTED) {
      nextStatus = TechnicalVisitStatus.CANCELLED;
    }

    if (!nextStatus || technicalVisit.status === nextStatus) {
      return;
    }

    await tx.technicalVisit.update({
      where: { id: technicalVisit.id },
      data: {
        status: nextStatus,
        completedAt:
          nextStatus === TechnicalVisitStatus.COMPLETED
            ? technicalVisit.completedAt ?? new Date()
            : technicalVisit.completedAt,
        summary: approval.comments ?? undefined,
      },
    });

    await this.ledgerWriterService.appendEventInTransaction(tx, {
      entityType: 'TECHNICAL_VISIT',
      entityId: technicalVisit.id,
      eventType:
        nextStatus === TechnicalVisitStatus.COMPLETED
          ? 'TECHNICAL_VISIT_APPROVED'
          : 'TECHNICAL_VISIT_REJECTED',
      metadata: {
        approvalId: approval.id,
      },
    });

    await tx.auditEvent.create({
      data: {
        entityType: 'TECHNICAL_VISIT',
        entityId: technicalVisit.id,
        action: 'TECHNICAL_VISIT_STATUS_UPDATED_BY_APPROVAL',
        actorUserId: approval.decidedByUserId ?? dto.decidedByUserId,
        payload: {
          status: nextStatus,
          approvalId: approval.id,
          notes: approval.comments,
        },
      },
    });
  }

  private buildApprovalEntityLinks(
    entityType: ApprovalEntityType,
    entityId: string,
  ): Pick<Prisma.ApprovalCreateInput, 'contract' | 'divergence' | 'technicalVisit'> {
    if (entityType === ApprovalEntityType.CONTRACT) {
      return {
        contract: { connect: { id: entityId } },
      };
    }
    if (entityType === ApprovalEntityType.DIVERGENCE) {
      return {
        divergence: { connect: { id: entityId } },
      };
    }
    if (entityType === ApprovalEntityType.TECHNICAL_VISIT) {
      return {
        technicalVisit: { connect: { id: entityId } },
      };
    }

    return {};
  }

  private async assertEntityExists(entityType: ApprovalEntityType, entityId: string): Promise<void> {
    if (entityType === ApprovalEntityType.CONTRACT) {
      await this.assertExists(() => this.prisma.contract.findUnique({ where: { id: entityId } }), 'Contract');
      return;
    }

    if (entityType === ApprovalEntityType.DIVERGENCE) {
      await this.assertExists(() => this.prisma.divergence.findUnique({ where: { id: entityId } }), 'Divergence');
      return;
    }

    if (entityType === ApprovalEntityType.RECEIPT) {
      await this.assertExists(() => this.prisma.receipt.findUnique({ where: { id: entityId } }), 'Receipt');
      return;
    }

    if (entityType === ApprovalEntityType.DISPATCH) {
      await this.assertExists(() => this.prisma.dispatch.findUnique({ where: { id: entityId } }), 'Dispatch');
      return;
    }

    if (entityType === ApprovalEntityType.WITHDRAWAL) {
      await this.assertExists(() => this.prisma.withdrawal.findUnique({ where: { id: entityId } }), 'Withdrawal');
      return;
    }

    if (entityType === ApprovalEntityType.SUPPLY_REQUEST) {
      await this.assertExists(() => this.prisma.supplyRequest.findUnique({ where: { id: entityId } }), 'Supply request');
      return;
    }

    await this.assertExists(
      () => this.prisma.technicalVisit.findUnique({ where: { id: entityId } }),
      'Technical visit',
    );
  }

  private async assertApprovalEntityScope(
    user: AuthenticatedUser,
    entityType: ApprovalEntityType,
    entityId: string,
  ): Promise<void> {
    if (entityType === ApprovalEntityType.CONTRACT) {
      const contract = await this.prisma.contract.findUnique({
        where: { id: entityId },
        include: {
          franchise: true,
        },
      });

      if (!contract || this.authorizationScopeService.filterContracts(user, [contract]).length === 0) {
        throw new NotFoundException('Approval target not found.');
      }

      return;
    }

    if (entityType === ApprovalEntityType.DIVERGENCE) {
      const divergence = await this.prisma.divergence.findUnique({
        where: { id: entityId },
        include: {
          contract: {
            include: {
              franchise: true,
            },
          },
          technicalVisit: {
            include: {
              franchise: true,
            },
          },
        },
      });

      if (!divergence || this.authorizationScopeService.filterDivergences(user, [divergence]).length === 0) {
        throw new NotFoundException('Approval target not found.');
      }

      return;
    }

    const technicalVisit = await this.prisma.technicalVisit.findUnique({
      where: { id: entityId },
      include: {
        franchise: true,
      },
    });

    const syntheticApproval = technicalVisit ? [{ technicalVisit }] : [];
    if (!technicalVisit || this.authorizationScopeService.filterApprovals(user, syntheticApproval).length === 0) {
      throw new NotFoundException('Approval target not found.');
    }
  }

  private async assertExists<T>(
    provider: () => Promise<T | null>,
    label: string,
  ): Promise<void> {
    const result = await provider();
    if (!result) {
      throw new NotFoundException(`${label} not found.`);
    }
  }

  private async assertActiveUser(userId: string | undefined, label: string): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException(`${label} not found or inactive.`);
    }
  }
}
