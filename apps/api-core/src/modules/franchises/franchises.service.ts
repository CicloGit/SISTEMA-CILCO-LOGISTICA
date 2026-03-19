import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CompanyType, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateFranchiseDto } from './dto/create-franchise.dto';
import { UpdateFranchiseDto } from './dto/update-franchise.dto';
import { FranchisesRepository } from './franchises.repository';

@Injectable()
export class FranchisesService {
  constructor(
    private readonly franchisesRepository: FranchisesRepository,
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateFranchiseDto) {
    const normalizedCode = this.normalizeCode(dto.code);

    const existingByCode = await this.franchisesRepository.findByCode(normalizedCode);
    if (existingByCode) {
      throw new ConflictException('Franchise code already exists.');
    }

    await this.assertFranchiseCompany(dto.companyId);

    return this.franchisesRepository.create({
      code: normalizedCode,
      name: dto.name.trim(),
      active: dto.active ?? true,
      company: {
        connect: {
          id: dto.companyId,
        },
      },
    });
  }

  findMany() {
    return this.franchisesRepository.findMany();
  }

  async findById(id: string) {
    const franchise = await this.franchisesRepository.findById(id);
    if (!franchise) {
      throw new NotFoundException('Franchise not found.');
    }

    return franchise;
  }

  async update(id: string, dto: UpdateFranchiseDto) {
    await this.findById(id);

    if (dto.companyId) {
      await this.assertFranchiseCompany(dto.companyId);
    }

    const data: Prisma.FranchiseUpdateInput = {
      name: dto.name?.trim(),
      active: dto.active,
    };

    if (dto.companyId) {
      data.company = {
        connect: {
          id: dto.companyId,
        },
      };
    }

    return this.franchisesRepository.update(id, data);
  }

  private async assertFranchiseCompany(companyId: string): Promise<void> {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, type: true, isActive: true },
    });

    if (!company || !company.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }

    if (company.type !== CompanyType.FRANQUIA) {
      throw new BadRequestException('Company type must be FRANQUIA to be linked to a franchise.');
    }
  }

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }
}
