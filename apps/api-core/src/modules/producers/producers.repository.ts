import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class ProducersRepository {
  constructor(private readonly prisma: PrismaService) {}

  createProfile(data: Prisma.ProducerProfileCreateInput) {
    return this.prisma.producerProfile.create({
      data,
      include: {
        company: true,
        preferredTerritory: true,
        primaryFranchise: true,
      },
    });
  }

  findProfiles() {
    return this.prisma.producerProfile.findMany({
      include: {
        company: true,
        preferredTerritory: true,
        primaryFranchise: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findProfileById(id: string) {
    return this.prisma.producerProfile.findUnique({
      where: { id },
      include: {
        company: true,
        preferredTerritory: true,
        primaryFranchise: true,
      },
    });
  }

  findProfileByCompanyId(companyId: string) {
    return this.prisma.producerProfile.findUnique({
      where: { companyId },
    });
  }

  updateProfile(id: string, data: Prisma.ProducerProfileUpdateInput) {
    return this.prisma.producerProfile.update({
      where: { id },
      data,
      include: {
        company: true,
        preferredTerritory: true,
        primaryFranchise: true,
      },
    });
  }
}
