import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class PickingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany() {
    return this.prisma.picking.findMany({
      include: {
        order: true,
        franchise: true,
        items: {
          include: { product: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.picking.findUnique({
      where: { id },
      include: {
        order: true,
        franchise: true,
        items: {
          include: { product: true },
        },
      },
    });
  }

  findByOrderId(orderId: string) {
    return this.prisma.picking.findUnique({
      where: { orderId },
      include: {
        order: true,
        franchise: true,
        items: {
          include: { product: true },
        },
      },
    });
  }
}
