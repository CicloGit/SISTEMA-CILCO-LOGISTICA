import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class SuppliersRepository {
  constructor(private readonly prisma: PrismaService) {}

  createOffer(data: Prisma.SupplierOfferCreateInput) {
    return this.prisma.supplierOffer.create({
      data,
      include: {
        company: true,
        product: true,
        territory: true,
        franchise: true,
      },
    });
  }

  findOffers() {
    return this.prisma.supplierOffer.findMany({
      include: {
        company: true,
        product: true,
        territory: true,
        franchise: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  createSupplyRequest(data: Prisma.SupplyRequestCreateInput) {
    return this.prisma.supplyRequest.create({
      data,
      include: {
        order: true,
        territory: true,
        targetFranchise: true,
        supplierCompany: true,
        producerCompany: true,
      },
    });
  }

  findSupplyRequests() {
    return this.prisma.supplyRequest.findMany({
      include: {
        order: true,
        territory: true,
        targetFranchise: true,
        supplierCompany: true,
        producerCompany: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findSupplyRequestById(id: string) {
    return this.prisma.supplyRequest.findUnique({
      where: { id },
      include: {
        order: true,
        territory: true,
        targetFranchise: true,
        supplierCompany: true,
        producerCompany: true,
      },
    });
  }

  updateSupplyRequest(id: string, data: Prisma.SupplyRequestUpdateInput) {
    return this.prisma.supplyRequest.update({
      where: { id },
      data,
      include: {
        order: true,
        territory: true,
        targetFranchise: true,
        supplierCompany: true,
        producerCompany: true,
      },
    });
  }
}
