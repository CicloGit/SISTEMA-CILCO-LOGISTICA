import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.OrderCreateInput) {
    return this.prisma.order.create({
      data,
      include: {
        customerCompany: true,
        territory: true,
        franchise: true,
        items: {
          include: {
            product: true,
          },
        },
        participations: true,
      },
    });
  }

  findMany() {
    return this.prisma.order.findMany({
      include: {
        customerCompany: true,
        territory: true,
        franchise: true,
        items: {
          include: { product: true },
        },
        participations: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  findById(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      include: {
        customerCompany: true,
        territory: true,
        franchise: true,
        items: {
          include: { product: true },
        },
        participations: true,
      },
    });
  }
}
