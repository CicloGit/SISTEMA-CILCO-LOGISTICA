import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class TerritoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.TerritoryCreateInput) {
    return this.prisma.territory.create({
      data,
    });
  }

  findMany() {
    return this.prisma.territory.findMany({
      include: {
        assignments: {
          include: {
            franchise: true,
          },
          orderBy: {
            priority: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  findById(id: string) {
    return this.prisma.territory.findUnique({
      where: { id },
      include: {
        assignments: {
          include: {
            franchise: true,
          },
          orderBy: {
            priority: 'asc',
          },
        },
      },
    });
  }

  findByCode(code: string) {
    return this.prisma.territory.findUnique({
      where: { code },
    });
  }

  update(id: string, data: Prisma.TerritoryUpdateInput) {
    return this.prisma.territory.update({
      where: { id },
      data,
    });
  }

  upsertAssignment(data: {
    territoryId: string;
    franchiseId: string;
    priority: number;
    active: boolean;
  }) {
    return this.prisma.territoryAssignment.upsert({
      where: {
        territoryId_franchiseId: {
          territoryId: data.territoryId,
          franchiseId: data.franchiseId,
        },
      },
      update: {
        priority: data.priority,
        active: data.active,
      },
      create: {
        territoryId: data.territoryId,
        franchiseId: data.franchiseId,
        priority: data.priority,
        active: data.active,
      },
      include: {
        territory: true,
        franchise: true,
      },
    });
  }

  findAssignmentByTerritoryAndFranchise(territoryId: string, franchiseId: string) {
    return this.prisma.territoryAssignment.findFirst({
      where: {
        territoryId,
        franchiseId,
        active: true,
        territory: {
          active: true,
        },
        franchise: {
          active: true,
        },
      },
      include: {
        territory: true,
        franchise: true,
      },
    });
  }

  findPrimaryActiveAssignment(territoryId: string) {
    return this.prisma.territoryAssignment.findFirst({
      where: {
        territoryId,
        active: true,
        territory: {
          active: true,
        },
        franchise: {
          active: true,
        },
      },
      orderBy: {
        priority: 'asc',
      },
      include: {
        territory: true,
        franchise: true,
      },
    });
  }

  createAuditEvent(data: {
    entityType: string;
    entityId: string;
    action: string;
    payload?: Prisma.InputJsonValue;
    actorUserId?: string;
  }) {
    return this.prisma.auditEvent.create({
      data,
    });
  }
}
