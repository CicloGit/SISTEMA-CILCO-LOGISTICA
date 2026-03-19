import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { CompaniesRepository } from './companies.repository';

@Injectable()
export class CompaniesService {
  constructor(private readonly companiesRepository: CompaniesRepository) {}

  async create(dto: CreateCompanyDto) {
    const documentNumber = this.normalizeDocument(dto.documentNumber);

    const existing = await this.companiesRepository.findByDocumentNumber(documentNumber);
    if (existing) {
      throw new ConflictException('Company with this document already exists.');
    }

    return this.companiesRepository.create({
      legalName: dto.legalName.trim(),
      tradeName: dto.tradeName?.trim(),
      documentNumber,
      type: dto.type,
    });
  }

  findMany() {
    return this.companiesRepository.findMany();
  }

  async findById(id: string) {
    const company = await this.companiesRepository.findById(id);
    if (!company) {
      throw new NotFoundException('Company not found.');
    }

    return company;
  }

  async update(id: string, dto: UpdateCompanyDto) {
    await this.findById(id);

    if (dto.documentNumber) {
      const normalized = this.normalizeDocument(dto.documentNumber);
      const existing = await this.companiesRepository.findByDocumentNumber(normalized);
      if (existing && existing.id !== id) {
        throw new ConflictException('Company with this document already exists.');
      }
    }

    return this.companiesRepository.update(id, {
      legalName: dto.legalName?.trim(),
      tradeName: dto.tradeName === null ? null : dto.tradeName?.trim(),
      documentNumber: dto.documentNumber ? this.normalizeDocument(dto.documentNumber) : undefined,
      type: dto.type,
      isActive: dto.isActive,
    });
  }

  private normalizeDocument(document: string): string {
    return document.replace(/\D/g, '');
  }
}
