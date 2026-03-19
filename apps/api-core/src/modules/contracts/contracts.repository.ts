import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class ContractsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.ContractCreateInput) {
    return this.prisma.contract.create({
      data,
      include: {
        franchise: true,
        supplierCompany: true,
        producerCompany: true,
        createdByUser: true,
      },
    });
  }

  findMany() {
    return this.prisma.contract.findMany({
      include: {
        franchise: true,
        supplierCompany: true,
        producerCompany: true,
        createdByUser: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.contract.findUnique({
      where: { id },
      include: {
        franchise: true,
        supplierCompany: true,
        producerCompany: true,
        createdByUser: true,
      },
    });
  }

  findByContractNumber(contractNumber: string) {
    return this.prisma.contract.findUnique({
      where: { contractNumber },
    });
  }

  update(id: string, data: Prisma.ContractUpdateInput) {
    return this.prisma.contract.update({
      where: { id },
      data,
      include: {
        franchise: true,
        supplierCompany: true,
        producerCompany: true,
        createdByUser: true,
      },
    });
  }
}
