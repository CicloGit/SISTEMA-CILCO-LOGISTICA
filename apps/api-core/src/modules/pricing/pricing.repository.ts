import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class PricingRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.PriceCreateInput) {
    return this.prisma.price.create({
      data,
      include: {
        product: true,
        territory: true,
        franchise: true,
      },
    });
  }

  findMany() {
    return this.prisma.price.findMany({
      include: {
        product: true,
        territory: true,
        franchise: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findApplicablePrices(params: {
    productId: string;
    channel: Prisma.PriceWhereInput['channel'];
    territoryId?: string;
    franchiseId?: string;
    at: Date;
  }) {
    return this.prisma.price.findMany({
      where: {
        productId: params.productId,
        channel: params.channel,
        isActive: true,
        startsAt: {
          lte: params.at,
        },
        OR: [{ endsAt: null }, { endsAt: { gte: params.at } }],
      },
      include: {
        product: true,
        territory: true,
        franchise: true,
      },
      orderBy: {
        startsAt: 'desc',
      },
    });
  }
}
