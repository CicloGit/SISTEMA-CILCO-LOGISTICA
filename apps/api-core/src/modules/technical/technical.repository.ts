import { Injectable } from '@nestjs/common';
import { Prisma, TechnicalVisitStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class TechnicalRepository {
  constructor(private readonly prisma: PrismaService) {}

  createVisit(data: Prisma.TechnicalVisitCreateInput) {
    return this.prisma.technicalVisit.create({
      data,
      include: {
        technicalCompany: true,
        producerCompany: true,
        franchise: true,
        territory: true,
      },
    });
  }

  findVisits() {
    return this.prisma.technicalVisit.findMany({
      include: {
        technicalCompany: true,
        producerCompany: true,
        franchise: true,
        territory: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findVisitById(id: string) {
    return this.prisma.technicalVisit.findUnique({
      where: { id },
      include: {
        technicalCompany: true,
        producerCompany: true,
        franchise: true,
        territory: true,
      },
    });
  }

  updateVisitStatus(id: string, status: TechnicalVisitStatus, data?: Prisma.TechnicalVisitUpdateInput) {
    return this.prisma.technicalVisit.update({
      where: { id },
      data: {
        status,
        ...data,
      },
      include: {
        technicalCompany: true,
        producerCompany: true,
        franchise: true,
        territory: true,
      },
    });
  }
}
