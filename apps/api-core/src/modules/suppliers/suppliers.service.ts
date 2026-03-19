import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CompanyType, Prisma, SupplyOriginType, SupplyRequestStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { TerritoriesRepository } from '../territories/territories.repository';
import { CreateSupplierOfferDto } from './dto/create-supplier-offer.dto';
import { CreateSupplyRequestDto } from './dto/create-supply-request.dto';
import { UpdateSupplyRequestStatusDto } from './dto/update-supply-request-status.dto';
import { SuppliersRepository } from './suppliers.repository';

export function assertNoBypassOrThrow(input: {
  orderTerritoryId: string;
  orderFranchiseId: string;
  territoryId: string;
  targetFranchiseId: string;
}) {
  if (input.territoryId !== input.orderTerritoryId) {
    throw new BadRequestException('R4 violation: supply request territory must match the order territory.');
  }
  if (input.targetFranchiseId !== input.orderFranchiseId) {
    throw new BadRequestException(
      'R4 violation: supplier/producer must fulfill through the order responsible franchise.',
    );
  }
}

export function assertSupplyRequestTransitionOrThrow(input: {
  currentStatus: SupplyRequestStatus;
  nextStatus: SupplyRequestStatus;
  role?: AuthenticatedUser['role'];
}) {
  const { currentStatus, nextStatus, role } = input;

  if (currentStatus === nextStatus) {
    return;
  }

  if (
    currentStatus === SupplyRequestStatus.CANCELLED ||
    currentStatus === SupplyRequestStatus.FULFILLED
  ) {
    throw new BadRequestException('Cancelled or fulfilled supply requests cannot change status.');
  }

  if (nextStatus === SupplyRequestStatus.CANCELLED) {
    if (role && role !== 'PLATFORM_ADMIN' && role !== 'FRANCHISE_MANAGER' && role !== 'FRANCHISE_OPERATOR') {
      throw new BadRequestException('Only franchise users can cancel supply requests.');
    }
    return;
  }

  if (
    nextStatus === SupplyRequestStatus.ACCEPTED ||
    nextStatus === SupplyRequestStatus.REJECTED
  ) {
    if (currentStatus !== SupplyRequestStatus.REQUESTED) {
      throw new BadRequestException('Only requested supply requests can be accepted or rejected.');
    }
    if (role && role !== 'PLATFORM_ADMIN' && role !== 'SUPPLIER_OPERATOR' && role !== 'PRODUCER_OPERATOR') {
      throw new BadRequestException('Only supplier or producer users can answer supply requests.');
    }
    return;
  }

  if (nextStatus === SupplyRequestStatus.FULFILLED) {
    if (currentStatus !== SupplyRequestStatus.ACCEPTED) {
      throw new BadRequestException('Only accepted supply requests can be fulfilled.');
    }
    if (role && role !== 'PLATFORM_ADMIN' && role !== 'SUPPLIER_OPERATOR' && role !== 'PRODUCER_OPERATOR') {
      throw new BadRequestException('Only supplier or producer users can fulfill supply requests.');
    }
  }
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly suppliersRepository: SuppliersRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly territoriesRepository: TerritoriesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findOffers(user?: AuthenticatedUser) {
    const offers = await this.suppliersRepository.findOffers();
    return user ? this.authorizationScopeService.filterSupplierOffers(user, offers) : offers;
  }

  async createOffer(dto: CreateSupplierOfferDto, user?: AuthenticatedUser) {
    if (user) {
      if (user.role === 'SUPPLIER_OPERATOR') {
        await this.authorizationScopeService.assertSupplierCompanyScope(user, dto.companyId);
      }
      if (user.role === 'PRODUCER_OPERATOR') {
        await this.authorizationScopeService.assertProducerCompanyScope(user, dto.companyId);
      }
      if (dto.franchiseId) {
        await this.authorizationScopeService.assertFranchiseScope(user, dto.franchiseId);
      }
    }
    await this.assertOfferCompany(dto.companyId);
    await this.assertProductActive(dto.productId);
    await this.assertTerritoryAndFranchiseContext(dto.territoryId, dto.franchiseId);

    const offer = await this.suppliersRepository.createOffer({
      company: { connect: { id: dto.companyId } },
      product: { connect: { id: dto.productId } },
      territory: dto.territoryId ? { connect: { id: dto.territoryId } } : undefined,
      franchise: dto.franchiseId ? { connect: { id: dto.franchiseId } } : undefined,
      availableQty: this.toQuantity(dto.availableQty),
      unitPrice: this.toMoney(dto.unitPrice),
      isActive: dto.isActive ?? true,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'SUPPLIER_OFFER',
        entityId: offer.id,
        action: 'SUPPLIER_OFFER_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          companyId: offer.companyId,
          productId: offer.productId,
          territoryId: offer.territoryId,
          franchiseId: offer.franchiseId,
        },
      },
    });

    return offer;
  }

  async findSupplyRequests(user?: AuthenticatedUser) {
    const requests = await this.suppliersRepository.findSupplyRequests();
    return user ? this.authorizationScopeService.filterSupplyRequests(user, requests) : requests;
  }

  async createSupplyRequest(dto: CreateSupplyRequestDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertFranchiseScope(user, dto.targetFranchiseId);
      if (user.role === 'SUPPLIER_OPERATOR') {
        if (dto.originType !== SupplyOriginType.SUPPLIER || !dto.supplierCompanyId) {
          throw new BadRequestException('Supplier operator must create supplier-origin supply requests for its own company.');
        }
        await this.authorizationScopeService.assertSupplierCompanyScope(user, dto.supplierCompanyId);
      }
      if (user.role === 'PRODUCER_OPERATOR') {
        if (dto.originType !== SupplyOriginType.PRODUCER || !dto.producerCompanyId) {
          throw new BadRequestException('Producer operator must create producer-origin supply requests for its own company.');
        }
        await this.authorizationScopeService.assertProducerCompanyScope(user, dto.producerCompanyId);
      }
    }
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      select: {
        id: true,
        territoryId: true,
        franchiseId: true,
      },
    });
    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    assertNoBypassOrThrow({
      orderTerritoryId: order.territoryId,
      orderFranchiseId: order.franchiseId,
      territoryId: dto.territoryId,
      targetFranchiseId: dto.targetFranchiseId,
    });

    await this.assertFranchiseActive(dto.targetFranchiseId);
    await this.assertTerritoryActive(dto.territoryId);

    if (dto.originType === SupplyOriginType.SUPPLIER) {
      if (!dto.supplierCompanyId || dto.producerCompanyId) {
        throw new BadRequestException('SUPPLIER request requires supplierCompanyId and forbids producerCompanyId.');
      }
      await this.assertCompanyType(dto.supplierCompanyId, CompanyType.FORNECEDOR);
    }

    if (dto.originType === SupplyOriginType.PRODUCER) {
      if (!dto.producerCompanyId || dto.supplierCompanyId) {
        throw new BadRequestException('PRODUCER request requires producerCompanyId and forbids supplierCompanyId.');
      }
      await this.assertCompanyType(dto.producerCompanyId, CompanyType.PRODUTOR);
    }

    const request = await this.suppliersRepository.createSupplyRequest({
      order: { connect: { id: dto.orderId } },
      territory: { connect: { id: dto.territoryId } },
      targetFranchise: { connect: { id: dto.targetFranchiseId } },
      originType: dto.originType,
      supplierCompany: dto.supplierCompanyId ? { connect: { id: dto.supplierCompanyId } } : undefined,
      producerCompany: dto.producerCompanyId ? { connect: { id: dto.producerCompanyId } } : undefined,
      notes: dto.notes?.trim(),
      status: SupplyRequestStatus.REQUESTED,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'SUPPLY_REQUEST',
        entityId: request.id,
        action: 'SUPPLY_REQUEST_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          orderId: request.orderId,
          targetFranchiseId: request.targetFranchiseId,
          territoryId: request.territoryId,
          originType: request.originType,
        },
      },
    });

    return request;
  }

  async updateSupplyRequestStatus(id: string, dto: UpdateSupplyRequestStatusDto, user?: AuthenticatedUser) {
    const existing = await this.suppliersRepository.findSupplyRequestById(id);
    if (!existing) {
      throw new NotFoundException('Supply request not found.');
    }
    if (user && this.authorizationScopeService.filterSupplyRequests(user, [existing]).length === 0) {
      throw new NotFoundException('Supply request not found.');
    }

    assertSupplyRequestTransitionOrThrow({
      currentStatus: existing.status,
      nextStatus: dto.status,
      role: user?.role,
    });

    if (
      user?.role === 'SUPPLIER_OPERATOR' &&
      existing.supplierCompanyId !== user.companyId
    ) {
      throw new NotFoundException('Supply request not found.');
    }

    if (
      user?.role === 'PRODUCER_OPERATOR' &&
      existing.producerCompanyId !== user.companyId
    ) {
      throw new NotFoundException('Supply request not found.');
    }

    if (
      dto.status === SupplyRequestStatus.FULFILLED &&
      !dto.fulfilledAt
    ) {
      dto.fulfilledAt = new Date().toISOString();
    }

    if (
      (dto.status === SupplyRequestStatus.ACCEPTED || dto.status === SupplyRequestStatus.REJECTED) &&
      !dto.respondedAt
    ) {
      dto.respondedAt = new Date().toISOString();
    }

    const updated = await this.suppliersRepository.updateSupplyRequest(id, {
      status: dto.status,
      notes: dto.notes?.trim(),
      respondedAt:
        dto.status === SupplyRequestStatus.ACCEPTED || dto.status === SupplyRequestStatus.REJECTED
          ? new Date(dto.respondedAt!)
          : dto.status === SupplyRequestStatus.CANCELLED
            ? undefined
            : existing.respondedAt ?? undefined,
      fulfilledAt:
        dto.status === SupplyRequestStatus.FULFILLED
          ? new Date(dto.fulfilledAt!)
          : undefined,
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'SUPPLY_REQUEST',
        entityId: updated.id,
        action: 'SUPPLY_REQUEST_STATUS_UPDATED',
        actorUserId: dto.actorUserId,
        payload: {
          status: updated.status,
          respondedAt: updated.respondedAt?.toISOString() ?? null,
          fulfilledAt: updated.fulfilledAt?.toISOString() ?? null,
        },
      },
    });

    return updated;
  }

  private async assertOfferCompany(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, type: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
    if (company.type !== CompanyType.FORNECEDOR && company.type !== CompanyType.PRODUTOR) {
      throw new BadRequestException('Offer company must be FORNECEDOR or PRODUTOR.');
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

  private async assertProductActive(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isActive: true },
    });
    if (!product || !product.isActive) {
      throw new NotFoundException('Product not found or inactive.');
    }
  }

  private async assertTerritoryAndFranchiseContext(territoryId?: string, franchiseId?: string) {
    if (territoryId) {
      await this.assertTerritoryActive(territoryId);
    }
    if (franchiseId) {
      await this.assertFranchiseActive(franchiseId);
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

  private async assertFranchiseActive(franchiseId: string) {
    const franchise = await this.prisma.franchise.findUnique({
      where: { id: franchiseId },
      select: { id: true, active: true },
    });
    if (!franchise || !franchise.active) {
      throw new NotFoundException('Franchise not found or inactive.');
    }
  }

  private async assertTerritoryActive(territoryId: string) {
    const territory = await this.prisma.territory.findUnique({
      where: { id: territoryId },
      select: { id: true, active: true },
    });
    if (!territory || !territory.active) {
      throw new NotFoundException('Territory not found or inactive.');
    }
  }

  private toQuantity(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(3));
  }

  private toMoney(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
