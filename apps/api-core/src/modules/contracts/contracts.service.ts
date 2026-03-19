import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CompanyType,
  ContractStatus,
  ContractType,
  OperationalEventStatus,
  OperationalRiskLevel,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateContractDto } from './dto/create-contract.dto';
import { UpdateContractStatusDto } from './dto/update-contract-status.dto';
import { ContractsRepository } from './contracts.repository';

@Injectable()
export class ContractsService {
  constructor(
    private readonly contractsRepository: ContractsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const contracts = await this.contractsRepository.findMany();
    return user ? this.authorizationScopeService.filterContracts(user, contracts) : contracts;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const contract = await this.contractsRepository.findById(id);
    if (!contract) {
      throw new NotFoundException('Contract not found.');
    }
    if (user && this.authorizationScopeService.filterContracts(user, [contract]).length === 0) {
      throw new NotFoundException('Contract not found.');
    }
    return contract;
  }

  async create(dto: CreateContractDto, user?: AuthenticatedUser) {
    const normalizedNumber = dto.contractNumber.trim().toUpperCase();
    const existing = await this.contractsRepository.findByContractNumber(normalizedNumber);
    if (existing) {
      throw new ConflictException('Contract number already exists.');
    }

    if (user) {
      if (user.role === 'FRANCHISE_MANAGER' || user.role === 'FRANCHISE_OPERATOR') {
        await this.authorizationScopeService.assertFranchiseScope(user, dto.franchiseId);
      }
      if (user.role === 'SUPPLIER_OPERATOR') {
        if (!dto.supplierCompanyId) {
          throw new BadRequestException('Supplier operator must create a contract for its own company.');
        }
        await this.authorizationScopeService.assertSupplierCompanyScope(user, dto.supplierCompanyId);
      }
      if (user.role === 'PRODUCER_OPERATOR') {
        if (!dto.producerCompanyId) {
          throw new BadRequestException('Producer operator must create a contract for its own company.');
        }
        await this.authorizationScopeService.assertProducerCompanyScope(user, dto.producerCompanyId);
      }
    }

    await this.assertFranchiseActive(dto.franchiseId);
    await this.assertContractParties(dto);
    await this.assertCreatedByUser(dto.createdByUserId);

    const startDate = new Date(dto.startDate);
    const endDate = dto.endDate ? new Date(dto.endDate) : null;
    if (endDate && endDate < startDate) {
      throw new BadRequestException('endDate must be greater than or equal to startDate.');
    }

    const contract = await this.contractsRepository.create({
      contractNumber: normalizedNumber,
      type: dto.type,
      status: ContractStatus.DRAFT,
      startDate,
      endDate,
      valueAmount: dto.valueAmount !== undefined ? this.toMoney(dto.valueAmount) : undefined,
      currency: dto.currency ?? 'BRL',
      terms: dto.terms as Prisma.InputJsonValue | undefined,
      franchise: { connect: { id: dto.franchiseId } },
      supplierCompany: dto.supplierCompanyId ? { connect: { id: dto.supplierCompanyId } } : undefined,
      producerCompany: dto.producerCompanyId ? { connect: { id: dto.producerCompanyId } } : undefined,
      createdByUser: dto.createdByUserId ? { connect: { id: dto.createdByUserId } } : undefined,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'CONTRACT',
        entityId: contract.id,
        action: 'CONTRACT_CREATED',
        actorUserId: dto.createdByUserId,
        payload: {
          contractNumber: contract.contractNumber,
          type: contract.type,
          franchiseId: contract.franchiseId,
          supplierCompanyId: contract.supplierCompanyId,
          producerCompanyId: contract.producerCompanyId,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: {
          connect: {
            id: contract.supplierCompanyId ?? contract.producerCompanyId ?? contract.franchise.companyId,
          },
        },
        aggregateType: 'CONTRACT',
        aggregateId: contract.id,
        eventType: 'CONTRACT_CREATED',
        previousState: null,
        nextState: contract.status,
        triggeredByUser: dto.createdByUserId ? { connect: { id: dto.createdByUserId } } : undefined,
        riskLevel: OperationalRiskLevel.HIGH,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          contractNumber: contract.contractNumber,
          type: contract.type,
          franchiseId: contract.franchiseId,
        },
      },
    });

    return contract;
  }

  async updateStatus(id: string, dto: UpdateContractStatusDto, user?: AuthenticatedUser) {
    const contract = await this.findById(id, user);
    await this.assertStatusTransition(contract.status, dto.status);

    const updated = await this.contractsRepository.update(id, {
      status: dto.status,
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      terms: dto.notes ? { ...(contract.terms as Record<string, unknown> | null), statusNotes: dto.notes } : undefined,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'CONTRACT',
        entityId: updated.id,
        action: 'CONTRACT_STATUS_UPDATED',
        actorUserId: dto.actorUserId,
        payload: {
          previousStatus: contract.status,
          status: updated.status,
          notes: dto.notes ?? null,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: {
          connect: {
            id: updated.supplierCompanyId ?? updated.producerCompanyId ?? updated.franchise.companyId,
          },
        },
        aggregateType: 'CONTRACT',
        aggregateId: updated.id,
        eventType: `CONTRACT_${updated.status}`,
        previousState: contract.status,
        nextState: updated.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.HIGH,
        evidenceRequired: updated.status === ContractStatus.ACTIVE,
        status:
          updated.status === ContractStatus.ACTIVE
            ? OperationalEventStatus.EVIDENCE_PENDING
            : OperationalEventStatus.READY,
        payload: {
          contractNumber: updated.contractNumber,
          notes: dto.notes ?? null,
        },
      },
    });

    return updated;
  }

  private async assertFranchiseActive(franchiseId: string) {
    const franchise = await this.prisma.franchise.findUnique({
      where: { id: franchiseId },
      select: { id: true, active: true },
    });
    if (!franchise || !franchise.active) {
      throw new NotFoundException('Franchise not found or inactive.');
    }
  }

  private async assertContractParties(dto: CreateContractDto) {
    if (dto.type === ContractType.SUPPLY) {
      if (!dto.supplierCompanyId || dto.producerCompanyId) {
        throw new BadRequestException('SUPPLY contract requires supplierCompanyId only.');
      }
      await this.assertCompanyType(dto.supplierCompanyId, CompanyType.FORNECEDOR);
      return;
    }

    if (dto.type === ContractType.PRODUCTION) {
      if (!dto.producerCompanyId || dto.supplierCompanyId) {
        throw new BadRequestException('PRODUCTION contract requires producerCompanyId only.');
      }
      await this.assertCompanyType(dto.producerCompanyId, CompanyType.PRODUTOR);
      return;
    }

    if (!dto.supplierCompanyId && !dto.producerCompanyId) {
      throw new BadRequestException('Contract must reference at least one partner company.');
    }
    if (dto.supplierCompanyId) {
      await this.assertCompanyType(dto.supplierCompanyId, CompanyType.FORNECEDOR);
    }
    if (dto.producerCompanyId) {
      await this.assertCompanyType(dto.producerCompanyId, CompanyType.PRODUTOR);
    }
  }

  private async assertCompanyType(companyId: string, expectedType: CompanyType) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, type: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
    if (company.type !== expectedType) {
      throw new BadRequestException(`Company type must be ${expectedType}.`);
    }
  }

  private async assertCreatedByUser(userId?: string) {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException('User not found or inactive.');
    }
  }

  private async assertStatusTransition(current: ContractStatus, next: ContractStatus) {
    if (current === next) {
      return;
    }

    if (current === ContractStatus.TERMINATED || current === ContractStatus.EXPIRED) {
      throw new BadRequestException('Terminated/expired contracts cannot change status.');
    }

    if (next === ContractStatus.ACTIVE && current !== ContractStatus.DRAFT && current !== ContractStatus.SUSPENDED) {
      throw new BadRequestException('Only draft/suspended contracts can become active.');
    }
  }

  private toMoney(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
