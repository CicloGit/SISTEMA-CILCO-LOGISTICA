import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AssignFranchiseDto } from './dto/assign-franchise.dto';
import { CreateTerritoryDto } from './dto/create-territory.dto';
import { UpdateTerritoryDto } from './dto/update-territory.dto';
import { ValidateOrderContextDto } from './dto/validate-order-context.dto';
import { TerritoriesRepository } from './territories.repository';
import { TerritoryPolicyService } from './territory-policy.service';

@Injectable()
export class TerritoriesService {
  constructor(
    private readonly territoriesRepository: TerritoriesRepository,
    private readonly territoryPolicyService: TerritoryPolicyService,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateTerritoryDto) {
    const code = this.normalizeCode(dto.code);
    const zipCodeStart = this.normalizeZipCode(dto.zipCodeStart);
    const zipCodeEnd = this.normalizeZipCode(dto.zipCodeEnd);
    this.assertZipCodeRange(zipCodeStart, zipCodeEnd);

    const existing = await this.territoriesRepository.findByCode(code);
    if (existing) {
      throw new ConflictException('Territory code already exists.');
    }

    const territory = await this.territoriesRepository.create({
      code,
      name: dto.name.trim(),
      state: dto.state.trim().toUpperCase(),
      city: dto.city.trim(),
      zipCodeStart,
      zipCodeEnd,
      active: dto.active ?? true,
    });

    await this.territoriesRepository.createAuditEvent({
      entityType: 'TERRITORY',
      entityId: territory.id,
      action: 'TERRITORY_CREATED',
      payload: {
        code: territory.code,
        state: territory.state,
        city: territory.city,
      },
    });

    return territory;
  }

  findMany() {
    return this.territoriesRepository.findMany();
  }

  async findById(id: string) {
    const territory = await this.territoriesRepository.findById(id);
    if (!territory) {
      throw new NotFoundException('Territory not found.');
    }

    return territory;
  }

  async update(id: string, dto: UpdateTerritoryDto) {
    const current = await this.findById(id);

    const zipCodeStart = dto.zipCodeStart
      ? this.normalizeZipCode(dto.zipCodeStart)
      : current.zipCodeStart;
    const zipCodeEnd = dto.zipCodeEnd ? this.normalizeZipCode(dto.zipCodeEnd) : current.zipCodeEnd;
    this.assertZipCodeRange(zipCodeStart, zipCodeEnd);

    const updated = await this.territoriesRepository.update(id, {
      name: dto.name?.trim(),
      state: dto.state?.trim().toUpperCase(),
      city: dto.city?.trim(),
      zipCodeStart,
      zipCodeEnd,
      active: dto.active,
    });

    await this.territoriesRepository.createAuditEvent({
      entityType: 'TERRITORY',
      entityId: updated.id,
      action: 'TERRITORY_UPDATED',
      payload: {
        active: updated.active,
        zipCodeStart: updated.zipCodeStart,
        zipCodeEnd: updated.zipCodeEnd,
      },
    });

    return updated;
  }

  async assignFranchise(dto: AssignFranchiseDto) {
    await this.assertTerritoryExists(dto.territoryId);
    await this.assertFranchiseExistsAndActive(dto.franchiseId);

    const assignment = await this.territoriesRepository.upsertAssignment({
      territoryId: dto.territoryId,
      franchiseId: dto.franchiseId,
      priority: dto.priority,
      active: dto.active ?? true,
    });

    await this.territoriesRepository.createAuditEvent({
      entityType: 'TERRITORY_ASSIGNMENT',
      entityId: assignment.id,
      action: 'FRANCHISE_ASSIGNED_TO_TERRITORY',
      actorUserId: dto.actorUserId,
      payload: {
        territoryId: assignment.territoryId,
        franchiseId: assignment.franchiseId,
        priority: assignment.priority,
        active: assignment.active,
      },
    });

    return assignment;
  }

  resolveResponsibleFranchise(territoryId: string) {
    return this.territoryPolicyService.resolveResponsibleFranchise(territoryId);
  }

  validateOrderContext(dto: ValidateOrderContextDto) {
    return this.territoryPolicyService.validateOrderContext(dto);
  }

  private async assertTerritoryExists(territoryId: string): Promise<void> {
    const territory = await this.territoriesRepository.findById(territoryId);
    if (!territory) {
      throw new NotFoundException('Territory not found.');
    }
  }

  private async assertFranchiseExistsAndActive(franchiseId: string): Promise<void> {
    const franchise = await this.prisma.franchise.findUnique({
      where: { id: franchiseId },
      select: { id: true, active: true },
    });

    if (!franchise || !franchise.active) {
      throw new NotFoundException('Franchise not found or inactive.');
    }
  }

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }

  private normalizeZipCode(zipCode: string): string {
    const normalized = zipCode.replace(/\D/g, '');
    if (normalized.length !== 8) {
      throw new BadRequestException('Zip code must have 8 digits.');
    }

    return normalized;
  }

  private assertZipCodeRange(start: string, end: string): void {
    if (start > end) {
      throw new BadRequestException('zipCodeStart must be less than or equal to zipCodeEnd.');
    }
  }
}
