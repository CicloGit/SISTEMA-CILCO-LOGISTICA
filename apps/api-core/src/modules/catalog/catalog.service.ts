import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CatalogRepository } from './catalog.repository';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly catalogRepository: CatalogRepository) {}

  async create(dto: CreateProductDto) {
    const sku = this.normalizeSku(dto.sku);
    const existing = await this.catalogRepository.findBySku(sku);
    if (existing) {
      throw new ConflictException('Product SKU already exists.');
    }

    return this.catalogRepository.create({
      name: dto.name.trim(),
      sku,
      unit: dto.unit.trim().toUpperCase(),
      isActive: dto.isActive ?? true,
    });
  }

  findMany() {
    return this.catalogRepository.findMany();
  }

  async findById(id: string) {
    const product = await this.catalogRepository.findById(id);
    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return product;
  }

  async update(id: string, dto: UpdateProductDto) {
    await this.findById(id);

    return this.catalogRepository.update(id, {
      name: dto.name?.trim(),
      unit: dto.unit?.trim().toUpperCase(),
      isActive: dto.isActive,
    });
  }

  private normalizeSku(sku: string): string {
    return sku.trim().toUpperCase().replace(/\s+/g, '-');
  }
}
