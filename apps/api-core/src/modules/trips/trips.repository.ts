import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class TripsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany() {
    return this.prisma.trip.findMany({
      include: {
        dispatch: { include: { order: true, franchise: true } },
        logisticsCompany: true,
        trackingEvents: { orderBy: [{ occurredAt: 'desc' }], take: 1 },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.trip.findUnique({
      where: { id },
      include: {
        dispatch: { include: { order: true, franchise: true } },
        logisticsCompany: true,
        trackingEvents: { orderBy: [{ occurredAt: 'desc' }] },
      },
    });
  }

  findByDispatchId(dispatchId: string) {
    return this.prisma.trip.findUnique({
      where: { dispatchId },
      include: {
        dispatch: true,
        logisticsCompany: true,
      },
    });
  }
}
