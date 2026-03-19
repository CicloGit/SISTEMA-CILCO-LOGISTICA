import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthenticatedUser } from './interfaces/authenticated-user.interface';

@Injectable()
export class AuthorizationScopeService {
  constructor(private readonly prisma: PrismaService) {}

  isAdmin(user: AuthenticatedUser): boolean {
    return user.role === UserRole.PLATFORM_ADMIN;
  }

  assertOwnCompany(user: AuthenticatedUser, companyId: string | null | undefined, message?: string): void {
    if (this.isAdmin(user)) {
      return;
    }

    if (!companyId || !user.companyId || companyId !== user.companyId) {
      throw new ForbiddenException(message ?? 'Company is outside the user scope.');
    }
  }

  async assertFranchiseScope(user: AuthenticatedUser, franchiseId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    if (!user.companyId) {
      throw new ForbiddenException('User has no company scope.');
    }

    if (
      user.role === UserRole.FRANCHISE_MANAGER ||
      user.role === UserRole.FRANCHISE_OPERATOR
    ) {
      const franchise = await this.prisma.franchise.findUnique({
        where: { id: franchiseId },
        select: { id: true, companyId: true },
      });

      if (!franchise || franchise.companyId !== user.companyId) {
        throw new ForbiddenException('Franchise is outside the user scope.');
      }
    }
  }

  async assertSupplierCompanyScope(user: AuthenticatedUser, companyId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    if (user.role !== UserRole.SUPPLIER_OPERATOR) {
      throw new ForbiddenException('Supplier company is outside the user scope.');
    }

    this.assertOwnCompany(user, companyId, 'Supplier company is outside the user scope.');
  }

  async assertProducerCompanyScope(user: AuthenticatedUser, companyId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    if (user.role !== UserRole.PRODUCER_OPERATOR) {
      throw new ForbiddenException('Producer company is outside the user scope.');
    }

    this.assertOwnCompany(user, companyId, 'Producer company is outside the user scope.');
  }

  async assertTechnicalCompanyScope(user: AuthenticatedUser, companyId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    if (user.role !== UserRole.TECHNICIAN) {
      throw new ForbiddenException('Technical company is outside the user scope.');
    }

    this.assertOwnCompany(user, companyId, 'Technical company is outside the user scope.');
  }

  async assertLogisticsCompanyScope(user: AuthenticatedUser, companyId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    if (user.role !== UserRole.LOGISTICS_OPERATOR) {
      throw new ForbiddenException('Logistics company is outside the user scope.');
    }

    this.assertOwnCompany(user, companyId, 'Logistics company is outside the user scope.');
  }

  async assertOrganizationScope(user: AuthenticatedUser, organizationId: string): Promise<void> {
    if (this.isAdmin(user)) {
      return;
    }

    this.assertOwnCompany(user, organizationId, 'Organization is outside the user scope.');
  }

  filterOrders<T extends {
    customerCompanyId?: string | null;
    franchise?: { companyId?: string | null } | null;
    participations?: Array<{ companyId?: string | null }>;
  }>(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    return rows.filter((row) => {
      switch (user.role) {
        case UserRole.CUSTOMER:
          return row.customerCompanyId === user.companyId;
        case UserRole.FRANCHISE_MANAGER:
        case UserRole.FRANCHISE_OPERATOR:
          return row.franchise?.companyId === user.companyId;
        case UserRole.SUPPLIER_OPERATOR:
        case UserRole.PRODUCER_OPERATOR:
          return row.participations?.some((item) => item.companyId === user.companyId) ?? false;
        default:
          return false;
      }
    });
  }

  filterFranchiseOwned<T extends { franchise?: { companyId?: string | null } | null }>(
    user: AuthenticatedUser,
    rows: T[],
  ): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (
      user.role === UserRole.FRANCHISE_MANAGER ||
      user.role === UserRole.FRANCHISE_OPERATOR
    ) {
      return rows.filter((row) => row.franchise?.companyId === user.companyId);
    }

    if (user.role === UserRole.LOGISTICS_OPERATOR) {
      return rows.filter((row) => row.franchise?.companyId === user.companyId);
    }

    return [];
  }

  filterDispatches<
    T extends {
      franchise?: { companyId?: string | null } | null;
      trip?: { logisticsCompanyId?: string | null } | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (
      user.role === UserRole.FRANCHISE_MANAGER ||
      user.role === UserRole.FRANCHISE_OPERATOR
    ) {
      return rows.filter((row) => row.franchise?.companyId === user.companyId);
    }

    if (user.role === UserRole.LOGISTICS_OPERATOR) {
      return rows.filter((row) => row.trip?.logisticsCompanyId === user.companyId);
    }

    return [];
  }

  filterSupplierOffers<T extends { companyId: string }>(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user) || user.role === UserRole.FRANCHISE_MANAGER || user.role === UserRole.FRANCHISE_OPERATOR) {
      return rows;
    }

    if (user.role === UserRole.SUPPLIER_OPERATOR || user.role === UserRole.PRODUCER_OPERATOR) {
      return rows.filter((row) => row.companyId === user.companyId);
    }

    return [];
  }

  filterSupplyRequests<
    T extends {
      supplierCompanyId?: string | null;
      producerCompanyId?: string | null;
      targetFranchise?: { companyId?: string | null } | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    switch (user.role) {
      case UserRole.FRANCHISE_MANAGER:
      case UserRole.FRANCHISE_OPERATOR:
        return rows.filter((row) => row.targetFranchise?.companyId === user.companyId);
      case UserRole.SUPPLIER_OPERATOR:
        return rows.filter((row) => row.supplierCompanyId === user.companyId);
      case UserRole.PRODUCER_OPERATOR:
        return rows.filter((row) => row.producerCompanyId === user.companyId);
      default:
        return [];
    }
  }

  filterContracts<
    T extends {
      franchise?: { companyId?: string | null } | null;
      supplierCompanyId?: string | null;
      producerCompanyId?: string | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    switch (user.role) {
      case UserRole.FRANCHISE_MANAGER:
      case UserRole.FRANCHISE_OPERATOR:
        return rows.filter((row) => row.franchise?.companyId === user.companyId);
      case UserRole.SUPPLIER_OPERATOR:
        return rows.filter((row) => row.supplierCompanyId === user.companyId);
      case UserRole.PRODUCER_OPERATOR:
        return rows.filter((row) => row.producerCompanyId === user.companyId);
      default:
        return [];
    }
  }

  filterDivergences<
    T extends {
      ownerCompanyId?: string | null;
      contract?: {
        franchise?: { companyId?: string | null } | null;
        producerCompanyId?: string | null;
      } | null;
      technicalVisit?: {
        technicalCompanyId?: string | null;
        producerCompanyId?: string | null;
        franchise?: { companyId?: string | null } | null;
      } | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    switch (user.role) {
      case UserRole.FRANCHISE_MANAGER:
      case UserRole.FRANCHISE_OPERATOR:
        return rows.filter(
          (row) =>
            row.ownerCompanyId === user.companyId ||
            row.contract?.franchise?.companyId === user.companyId ||
            row.technicalVisit?.franchise?.companyId === user.companyId,
        );
      case UserRole.TECHNICIAN:
        return rows.filter((row) => row.technicalVisit?.technicalCompanyId === user.companyId);
      case UserRole.PRODUCER_OPERATOR:
        return rows.filter(
          (row) =>
            row.ownerCompanyId === user.companyId ||
            row.contract?.producerCompanyId === user.companyId ||
            row.technicalVisit?.producerCompanyId === user.companyId,
        );
      default:
        return [];
    }
  }

  filterApprovals<
    T extends {
      contract?: {
        franchise?: { companyId?: string | null } | null;
        supplierCompanyId?: string | null;
        producerCompanyId?: string | null;
      } | null;
      divergence?: {
        ownerCompanyId?: string | null;
        contract?: {
          franchise?: { companyId?: string | null } | null;
          producerCompanyId?: string | null;
        } | null;
        technicalVisit?: {
          technicalCompanyId?: string | null;
          producerCompanyId?: string | null;
          franchise?: { companyId?: string | null } | null;
        } | null;
      } | null;
      technicalVisit?: {
        technicalCompanyId?: string | null;
        producerCompanyId?: string | null;
        franchise?: { companyId?: string | null } | null;
      } | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    return rows.filter((row) => {
      const contractMatch =
        this.filterContracts(user, row.contract ? [row.contract] : []).length > 0;
      const divergenceMatch =
        this.filterDivergences(user, row.divergence ? [row.divergence] : []).length > 0;

      if (
        user.role === UserRole.FRANCHISE_MANAGER ||
        user.role === UserRole.FRANCHISE_OPERATOR
      ) {
        return (
          contractMatch ||
          divergenceMatch ||
          row.technicalVisit?.franchise?.companyId === user.companyId
        );
      }

      if (user.role === UserRole.TECHNICIAN) {
        return (
          divergenceMatch ||
          row.technicalVisit?.technicalCompanyId === user.companyId
        );
      }

      if (user.role === UserRole.PRODUCER_OPERATOR) {
        return (
          contractMatch ||
          divergenceMatch ||
          row.technicalVisit?.producerCompanyId === user.companyId
        );
      }

      if (user.role === UserRole.SUPPLIER_OPERATOR) {
        return contractMatch;
      }

      return false;
    });
  }

  filterTechnicalVisits<
    T extends {
      technicalCompanyId: string;
      producerCompanyId: string;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (user.role === UserRole.TECHNICIAN) {
      return rows.filter((row) => row.technicalCompanyId === user.companyId);
    }

    if (user.role === UserRole.PRODUCER_OPERATOR) {
      return rows.filter((row) => row.producerCompanyId === user.companyId);
    }

    return [];
  }

  filterProducerProfiles<T extends { companyId: string }>(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (user.role === UserRole.PRODUCER_OPERATOR) {
      return rows.filter((row) => row.companyId === user.companyId);
    }

    return [];
  }

  filterByOrganization<T extends { organizationId?: string; organization?: { id?: string } | null }>(
    user: AuthenticatedUser,
    rows: T[],
  ): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    return rows.filter(
      (row) => row.organizationId === user.companyId || row.organization?.id === user.companyId,
    );
  }

  filterSettlements<
    T extends {
      organizationId: string;
      commissions?: Array<{ beneficiaryCompanyId: string }>;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (user.role === UserRole.FRANCHISE_MANAGER || user.role === UserRole.FRANCHISE_OPERATOR) {
      return rows.filter((row) => row.organizationId === user.companyId);
    }

    if (user.role === UserRole.SUPPLIER_OPERATOR) {
      return rows.filter((row) =>
        row.commissions?.some((commission) => commission.beneficiaryCompanyId === user.companyId),
      );
    }

    return [];
  }

  filterCommissions<
    T extends {
      beneficiaryCompanyId: string;
      settlement?: { organizationId?: string | null } | null;
    },
  >(user: AuthenticatedUser, rows: T[]): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (user.role === UserRole.SUPPLIER_OPERATOR) {
      return rows.filter((row) => row.beneficiaryCompanyId === user.companyId);
    }

    if (user.role === UserRole.FRANCHISE_MANAGER || user.role === UserRole.FRANCHISE_OPERATOR) {
      return rows.filter((row) => row.settlement?.organizationId === user.companyId);
    }

    return [];
  }

  filterTrips<T extends { logisticsCompanyId?: string; trip?: { logisticsCompanyId?: string } | null }>(
    user: AuthenticatedUser,
    rows: T[],
  ): T[] {
    if (this.isAdmin(user)) {
      return rows;
    }

    if (user.role === UserRole.LOGISTICS_OPERATOR) {
      return rows.filter(
        (row) => row.logisticsCompanyId === user.companyId || row.trip?.logisticsCompanyId === user.companyId,
      );
    }

    return [];
  }
}
