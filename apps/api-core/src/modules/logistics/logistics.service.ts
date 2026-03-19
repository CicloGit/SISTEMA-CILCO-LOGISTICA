import { Injectable, NotFoundException } from '@nestjs/common';
import { CompanyType, DispatchStatus, TripStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { LogisticsDashboardQueryDto } from './dto/logistics-dashboard-query.dto';

@Injectable()
export class LogisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(query: LogisticsDashboardQueryDto) {
    if (query.logisticsCompanyId) {
      const company = await this.prisma.company.findUnique({
        where: { id: query.logisticsCompanyId },
        select: { id: true, type: true, isActive: true },
      });
      if (!company || !company.isActive) {
        throw new NotFoundException('Logistics company not found or inactive.');
      }
      if (company.type !== CompanyType.LOGISTICA) {
        throw new NotFoundException('Company is not a logistics operator.');
      }
    }

    const whereTrip = query.logisticsCompanyId
      ? {
          logisticsCompanyId: query.logisticsCompanyId,
        }
      : {};

    const [plannedTrips, inTransitTrips, completedTrips, openDispatches, deliveredDispatches, recentTracking] =
      await Promise.all([
        this.prisma.trip.count({ where: { ...whereTrip, status: TripStatus.PLANNED } }),
        this.prisma.trip.count({ where: { ...whereTrip, status: TripStatus.IN_TRANSIT } }),
        this.prisma.trip.count({ where: { ...whereTrip, status: TripStatus.COMPLETED } }),
        this.prisma.dispatch.count({ where: { status: DispatchStatus.DISPATCHED } }),
        this.prisma.dispatch.count({ where: { status: DispatchStatus.DELIVERED } }),
        this.prisma.trackingEvent.findMany({
          where: query.logisticsCompanyId
            ? {
                trip: {
                  logisticsCompanyId: query.logisticsCompanyId,
                },
              }
            : undefined,
          orderBy: [{ occurredAt: 'desc' }],
          take: 20,
          include: {
            trip: {
              include: {
                logisticsCompany: true,
                dispatch: true,
              },
            },
          },
        }),
      ]);

    return {
      filters: {
        logisticsCompanyId: query.logisticsCompanyId ?? null,
      },
      metrics: {
        plannedTrips,
        inTransitTrips,
        completedTrips,
        openDispatches,
        deliveredDispatches,
      },
      recentTracking,
    };
  }
}
