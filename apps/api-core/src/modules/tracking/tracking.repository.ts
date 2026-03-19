import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class TrackingRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByTripId(tripId: string) {
    return this.prisma.trackingEvent.findMany({
      where: { tripId },
      include: {
        trip: {
          select: {
            id: true,
            logisticsCompanyId: true,
          },
        },
      },
      orderBy: [{ occurredAt: 'desc' }],
      take: 500,
    });
  }
}
