import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { InventoryMovementsQueryDto } from './dto/inventory-movements-query.dto';

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBalancesByFranchise(franchiseId: string) {
    return this.prisma.inventoryBalance.findMany({
      where: { franchiseId },
      include: {
        product: true,
      },
      orderBy: [{ product: { name: 'asc' } }],
    });
  }

  findMovements(query: InventoryMovementsQueryDto) {
    return this.prisma.inventoryMovement.findMany({
      where: {
        franchiseId: query.franchiseId,
        productId: query.productId,
      },
      include: {
        product: true,
        franchise: true,
        document: true,
        actorUser: true,
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
    });
  }
}
