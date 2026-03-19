import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { TerritoriesService } from '../territories/territories.service';
import { ResolveOrderRoutingDto } from './dto/resolve-order-routing.dto';

@Injectable()
export class OrderRoutingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly territoriesService: TerritoriesService,
  ) {}

  async resolveOrderContext(dto: ResolveOrderRoutingDto) {
    const territoryId = await this.resolveTerritoryId(dto.territoryId, dto.zipCode);
    const context = await this.territoriesService.validateOrderContext({
      channel: dto.channel,
      territoryId,
      franchiseId: dto.franchiseId,
    });

    return {
      channel: dto.channel,
      territoryId: context.territoryId,
      franchiseId: context.franchiseId,
      resolvedBy: context.resolvedBy,
    };
  }

  async resolveTerritoryId(territoryId?: string, zipCode?: string): Promise<string> {
    if (territoryId) {
      const territory = await this.prisma.territory.findUnique({
        where: { id: territoryId },
        select: { id: true, active: true },
      });
      if (!territory || !territory.active) {
        throw new NotFoundException('Territory not found or inactive.');
      }
      return territory.id;
    }

    if (!zipCode) {
      throw new BadRequestException('Provide territoryId or zipCode to resolve routing.');
    }

    const normalizedZip = this.normalizeZipCode(zipCode);
    const territory = await this.prisma.territory.findFirst({
      where: {
        active: true,
        zipCodeStart: { lte: normalizedZip },
        zipCodeEnd: { gte: normalizedZip },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!territory) {
      throw new NotFoundException('No active territory found for zip code.');
    }

    return territory.id;
  }

  async resolveOnlineOrderContext(input: {
    territoryId?: string;
    zipCode?: string;
    franchiseId?: string;
    channel?: SalesChannel;
  }) {
    return this.resolveOrderContext({
      channel: input.channel ?? SalesChannel.ONLINE,
      territoryId: input.territoryId,
      zipCode: input.zipCode,
      franchiseId: input.franchiseId,
    });
  }

  private normalizeZipCode(zipCode: string): string {
    const normalized = zipCode.replace(/\D/g, '');
    if (normalized.length !== 8) {
      throw new BadRequestException('zipCode must have 8 digits.');
    }
    return normalized;
  }
}
