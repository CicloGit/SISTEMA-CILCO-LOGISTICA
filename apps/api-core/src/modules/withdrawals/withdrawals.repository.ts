import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class WithdrawalsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany() {
    return this.prisma.withdrawal.findMany({
      include: {
        order: true,
        franchise: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.withdrawal.findUnique({
      where: { id },
      include: {
        order: true,
        franchise: true,
      },
    });
  }

  findByOrderId(orderId: string) {
    return this.prisma.withdrawal.findUnique({
      where: { orderId },
      include: {
        order: true,
        franchise: true,
      },
    });
  }
}
