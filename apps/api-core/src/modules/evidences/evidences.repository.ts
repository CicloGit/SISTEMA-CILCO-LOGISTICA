import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class EvidencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.EventEvidenceCreateInput) {
    return this.prisma.eventEvidence.create({
      data,
      include: this.include(),
    });
  }

  findMany(eventId?: string) {
    return this.prisma.eventEvidence.findMany({
      where: eventId ? { eventId } : undefined,
      include: this.include(),
      orderBy: [{ capturedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.eventEvidence.findUnique({
      where: { id },
      include: this.include(),
    });
  }

  private include() {
    return {
      organization: true,
      event: true,
    } satisfies Prisma.EventEvidenceInclude;
  }
}
