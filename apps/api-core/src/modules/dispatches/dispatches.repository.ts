import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class DispatchesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany() {
    return this.prisma.dispatch.findMany({
      include: {
        order: true,
        franchise: true,
        trip: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.dispatch.findUnique({
      where: { id },
      include: {
        order: true,
        franchise: true,
        trip: true,
      },
    });
  }

  findByOrderId(orderId: string) {
    return this.prisma.dispatch.findUnique({
      where: { orderId },
      include: {
        order: true,
        franchise: true,
        trip: true,
      },
    });
  }
}
