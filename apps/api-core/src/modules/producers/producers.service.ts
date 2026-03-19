import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CompanyType, Prisma, ProducerProfileStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { TerritoriesRepository } from '../territories/territories.repository';
import { CreateProducerProfileDto } from './dto/create-producer-profile.dto';
import { UpdateProducerProfileDto } from './dto/update-producer-profile.dto';
import { ProducersRepository } from './producers.repository';

@Injectable()
export class ProducersService {
  constructor(
    private readonly producersRepository: ProducersRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly territoriesRepository: TerritoriesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async findProfiles(user?: AuthenticatedUser) {
    const profiles = await this.producersRepository.findProfiles();
    return user ? this.authorizationScopeService.filterProducerProfiles(user, profiles) : profiles;
  }

  async findProfileById(id: string, user?: AuthenticatedUser) {
    const profile = await this.producersRepository.findProfileById(id);
    if (!profile) {
      throw new NotFoundException('Producer profile not found.');
    }
    if (user && this.authorizationScopeService.filterProducerProfiles(user, [profile]).length === 0) {
      throw new NotFoundException('Producer profile not found.');
    }
    return profile;
  }

  async createProfile(dto: CreateProducerProfileDto, user?: AuthenticatedUser) {
    if (user?.role === 'PRODUCER_OPERATOR') {
      await this.authorizationScopeService.assertProducerCompanyScope(user, dto.companyId);
    }
    await this.assertProducerCompany(dto.companyId);
    await this.assertTerritoryAndFranchiseContext(dto.preferredTerritoryId, dto.primaryFranchiseId);

    const existing = await this.producersRepository.findProfileByCompanyId(dto.companyId);
    if (existing) {
      throw new ConflictException('Producer profile already exists for this company.');
    }

    const profile = await this.producersRepository.createProfile({
      company: { connect: { id: dto.companyId } },
      preferredTerritory: dto.preferredTerritoryId
        ? { connect: { id: dto.preferredTerritoryId } }
        : undefined,
      primaryFranchise: dto.primaryFranchiseId ? { connect: { id: dto.primaryFranchiseId } } : undefined,
      externalCode: dto.externalCode?.trim(),
      status: dto.status ?? ProducerProfileStatus.ACTIVE,
      notes: dto.notes?.trim(),
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'PRODUCER_PROFILE',
        entityId: profile.id,
        action: 'PRODUCER_PROFILE_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          companyId: profile.companyId,
          preferredTerritoryId: profile.preferredTerritoryId,
          primaryFranchiseId: profile.primaryFranchiseId,
        },
      },
    });

    return profile;
  }

  async updateProfile(id: string, dto: UpdateProducerProfileDto, user?: AuthenticatedUser) {
    await this.findProfileById(id, user);
    await this.assertTerritoryAndFranchiseContext(dto.preferredTerritoryId, dto.primaryFranchiseId);

    const data: Prisma.ProducerProfileUpdateInput = {
      status: dto.status,
      externalCode: dto.externalCode === null ? null : dto.externalCode?.trim(),
      notes: dto.notes === null ? null : dto.notes?.trim(),
    };

    if (dto.preferredTerritoryId !== undefined) {
      data.preferredTerritory = dto.preferredTerritoryId
        ? { connect: { id: dto.preferredTerritoryId } }
        : { disconnect: true };
    }

    if (dto.primaryFranchiseId !== undefined) {
      data.primaryFranchise = dto.primaryFranchiseId
        ? { connect: { id: dto.primaryFranchiseId } }
        : { disconnect: true };
    }

    const updated = await this.producersRepository.updateProfile(id, data);

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'PRODUCER_PROFILE',
        entityId: updated.id,
        action: 'PRODUCER_PROFILE_UPDATED',
        actorUserId: dto.actorUserId,
        payload: {
          status: updated.status,
          preferredTerritoryId: updated.preferredTerritoryId,
          primaryFranchiseId: updated.primaryFranchiseId,
        },
      },
    });

    return updated;
  }

  private async assertProducerCompany(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, type: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }
    if (company.type !== CompanyType.PRODUTOR) {
      throw new BadRequestException('Company type must be PRODUTOR.');
    }
  }

  private async assertTerritoryAndFranchiseContext(
    territoryId?: string | null,
    franchiseId?: string | null,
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
        throw new BadRequestException('Franchise is not assigned to the producer territory context.');
      }
    }
  }
}
