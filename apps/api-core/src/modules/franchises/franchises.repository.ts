import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class FranchisesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.FranchiseCreateInput) {
    return this.prisma.franchise.create({
      data,
      include: {
        company: true,
      },
    });
  }

  findMany() {
    return this.prisma.franchise.findMany({
      include: {
        company: true,
        territoryAssignments: {
          include: {
            territory: true,
          },
          orderBy: {
            priority: 'asc',
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findById(id: string) {
    return this.prisma.franchise.findUnique({
      where: { id },
      include: {
        company: true,
        territoryAssignments: {
          include: {
            territory: true,
          },
          orderBy: {
            priority: 'asc',
          },
        },
      },
    });
  }

  findByCode(code: string) {
    return this.prisma.franchise.findUnique({
      where: { code },
    });
  }

  update(id: string, data: Prisma.FranchiseUpdateInput) {
    return this.prisma.franchise.update({
      where: { id },
      data,
      include: {
        company: true,
      },
    });
  }
}
