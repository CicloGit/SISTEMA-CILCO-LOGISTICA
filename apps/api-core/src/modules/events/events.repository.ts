import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class EventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.OperationalEventCreateInput) {
    return this.prisma.operationalEvent.create({
      data,
      include: this.include(),
    });
  }

  findMany() {
    return this.prisma.operationalEvent.findMany({
      include: this.include(),
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.operationalEvent.findUnique({
      where: { id },
      include: this.include(),
    });
  }

  update(id: string, data: Prisma.OperationalEventUpdateInput) {
    return this.prisma.operationalEvent.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  private include() {
    return {
      organization: true,
      triggeredByUser: true,
      evidences: true,
      settlements: true,
    } satisfies Prisma.OperationalEventInclude;
  }
}
