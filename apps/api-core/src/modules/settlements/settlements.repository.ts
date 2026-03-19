import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class SettlementsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.FinancialSettlementCreateInput) {
    return this.prisma.financialSettlement.create({
      data,
      include: this.include(),
    });
  }

  findMany() {
    return this.prisma.financialSettlement.findMany({
      include: this.include(),
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.financialSettlement.findUnique({
      where: { id },
      include: this.include(),
    });
  }

  update(id: string, data: Prisma.FinancialSettlementUpdateInput) {
    return this.prisma.financialSettlement.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  private include() {
    return {
      organization: true,
      event: true,
      order: true,
      commissions: true,
    } satisfies Prisma.FinancialSettlementInclude;
  }
}
