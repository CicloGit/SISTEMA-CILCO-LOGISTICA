import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class CommissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.FinancialCommissionCreateInput) {
    return this.prisma.financialCommission.create({
      data,
      include: this.include(),
    });
  }

  findMany() {
    return this.prisma.financialCommission.findMany({
      include: this.include(),
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.financialCommission.findUnique({
      where: { id },
      include: this.include(),
    });
  }

  update(id: string, data: Prisma.FinancialCommissionUpdateInput) {
    return this.prisma.financialCommission.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  private include() {
    return {
      settlement: true,
      beneficiaryCompany: true,
    } satisfies Prisma.FinancialCommissionInclude;
  }
}
