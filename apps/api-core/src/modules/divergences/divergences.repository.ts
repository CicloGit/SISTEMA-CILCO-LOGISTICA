import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class DivergencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.DivergenceCreateInput) {
    return this.prisma.divergence.create({
      data,
      include: {
        reporterUser: true,
        ownerCompany: true,
        contract: true,
        technicalVisit: true,
      },
    });
  }

  findMany() {
    return this.prisma.divergence.findMany({
      include: {
        reporterUser: true,
        ownerCompany: true,
        contract: {
          include: {
            franchise: true,
          },
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
      },
      orderBy: [{ detectedAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.divergence.findUnique({
      where: { id },
      include: {
        reporterUser: true,
        ownerCompany: true,
        contract: {
          include: {
            franchise: true,
          },
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
      },
    });
  }

  update(id: string, data: Prisma.DivergenceUpdateInput) {
    return this.prisma.divergence.update({
      where: { id },
      data,
      include: {
        reporterUser: true,
        ownerCompany: true,
        contract: {
          include: {
            franchise: true,
          },
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
      },
    });
  }
}
