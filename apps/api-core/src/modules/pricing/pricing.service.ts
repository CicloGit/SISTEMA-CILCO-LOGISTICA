import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CurrencyCode, Price, Prisma, SalesChannel } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { TerritoriesRepository } from '../territories/territories.repository';
import { CreatePriceDto } from './dto/create-price.dto';
import { ResolvePriceDto } from './dto/resolve-price.dto';
import { PricingRepository } from './pricing.repository';

@Injectable()
export class PricingService {
  constructor(
    private readonly pricingRepository: PricingRepository,
    private readonly prisma: PrismaService,
    private readonly territoriesRepository: TerritoriesRepository,
  ) {}

  async create(dto: CreatePriceDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;

    if (endsAt && endsAt < startsAt) {
      throw new BadRequestException('endsAt must be greater than or equal to startsAt.');
    }

    await this.assertProductActive(dto.productId);
    await this.assertContext(dto.territoryId, dto.franchiseId);

    return this.pricingRepository.create({
      product: { connect: { id: dto.productId } },
      channel: dto.channel,
      territory: dto.territoryId ? { connect: { id: dto.territoryId } } : undefined,
      franchise: dto.franchiseId ? { connect: { id: dto.franchiseId } } : undefined,
      amount: this.toDecimal(dto.amount),
      currency: dto.currency ?? CurrencyCode.BRL,
      startsAt,
      endsAt,
      isActive: dto.isActive ?? true,
    });
  }

  findMany() {
    return this.pricingRepository.findMany();
  }

  async resolvePrice(dto: ResolvePriceDto) {
    const selected = await this.resolvePriceInternal({
      productId: dto.productId,
      channel: dto.channel,
      territoryId: dto.territoryId,
      franchiseId: dto.franchiseId,
    });

    return {
      id: selected.id,
      amount: selected.amount.toString(),
      currency: selected.currency,
      channel: selected.channel,
      territoryId: selected.territoryId,
      franchiseId: selected.franchiseId,
      startsAt: selected.startsAt,
      endsAt: selected.endsAt,
      source: this.classifySource(selected, dto.territoryId, dto.franchiseId),
    };
  }

  async resolveUnitPrice(params: {
    productId: string;
    channel: SalesChannel;
    territoryId: string;
    franchiseId: string;
  }) {
    const selected = await this.resolvePriceInternal(params);
    return selected.amount;
  }

  private async resolvePriceInternal(params: {
    productId: string;
    channel: SalesChannel;
    territoryId: string;
    franchiseId?: string;
  }): Promise<Price> {
    await this.assertProductActive(params.productId);
    await this.assertContext(params.territoryId, params.franchiseId);

    const candidates = await this.pricingRepository.findApplicablePrices({
      productId: params.productId,
      channel: params.channel,
      territoryId: params.territoryId,
      franchiseId: params.franchiseId,
      at: new Date(),
    });

    const ranked = candidates
      .map((price) => ({
        price,
        score: this.computeScore(price, params.territoryId, params.franchiseId),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    if (ranked.length === 0) {
      throw new NotFoundException('No active price found for this order context.');
    }

    return ranked[0].price;
  }

  private computeScore(price: Price, territoryId: string, franchiseId?: string): number {
    const territoryMatch = price.territoryId === territoryId;
    const franchiseMatch = franchiseId ? price.franchiseId === franchiseId : false;
    const global = !price.territoryId && !price.franchiseId;

    if (territoryMatch && franchiseMatch) return 400;
    if (territoryMatch && !price.franchiseId) return 300;
    if (!price.territoryId && franchiseMatch) return 200;
    if (global) return 100;
    return 0;
  }

  private classifySource(price: Price, territoryId: string, franchiseId?: string) {
    if (price.territoryId === territoryId && price.franchiseId && price.franchiseId === franchiseId) {
      return 'TERRITORY_FRANCHISE';
    }
    if (price.territoryId === territoryId && !price.franchiseId) {
      return 'TERRITORY';
    }
    if (!price.territoryId && price.franchiseId && price.franchiseId === franchiseId) {
      return 'FRANCHISE';
    }
    return 'GLOBAL';
  }

  private async assertProductActive(productId: string): Promise<void> {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, isActive: true },
    });
    if (!product || !product.isActive) {
      throw new NotFoundException('Product not found or inactive.');
    }
  }

  private async assertContext(territoryId?: string, franchiseId?: string): Promise<void> {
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

  private toDecimal(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
