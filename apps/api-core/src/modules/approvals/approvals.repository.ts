import { Injectable } from '@nestjs/common';
import { ApprovalEntityType, ApprovalStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class ApprovalsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.ApprovalCreateInput) {
    return this.prisma.approval.create({
      data,
      include: {
        contract: {
          include: {
            franchise: true,
          },
        },
        divergence: {
          include: {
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
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
        requestedByUser: true,
        decidedByUser: true,
      },
    });
  }

  findMany() {
    return this.prisma.approval.findMany({
      include: {
        contract: {
          include: {
            franchise: true,
          },
        },
        divergence: {
          include: {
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
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
        requestedByUser: true,
        decidedByUser: true,
      },
      orderBy: [{ requestedAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.approval.findUnique({
      where: { id },
      include: {
        contract: {
          include: {
            franchise: true,
          },
        },
        divergence: {
          include: {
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
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
        requestedByUser: true,
        decidedByUser: true,
      },
    });
  }

  findPendingByEntity(entityType: ApprovalEntityType, entityId: string) {
    return this.prisma.approval.findFirst({
      where: {
        entityType,
        entityId,
        status: ApprovalStatus.PENDING,
      },
    });
  }

  update(id: string, data: Prisma.ApprovalUpdateInput) {
    return this.prisma.approval.update({
      where: { id },
      data,
      include: {
        contract: {
          include: {
            franchise: true,
          },
        },
        divergence: {
          include: {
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
        },
        technicalVisit: {
          include: {
            franchise: true,
          },
        },
        requestedByUser: true,
        decidedByUser: true,
      },
    });
  }
}
