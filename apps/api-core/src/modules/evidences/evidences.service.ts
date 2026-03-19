import { Injectable, NotFoundException } from '@nestjs/common';
import { OperationalEventStatus, Prisma } from '@prisma/client';
import crypto from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { LedgerWriterService } from '../ledger/ledger-writer.service';
import { CreateEventEvidenceDto } from './dto/create-event-evidence.dto';
import { EvidencesRepository } from './evidences.repository';

export function buildEvidenceHash(params: {
  eventId: string;
  evidenceType: string;
  capturedAt: string;
  fileUrl?: string;
  gpsLat?: number;
  gpsLng?: number;
  deviceId?: string;
}) {
  return crypto.createHash('sha256').update(JSON.stringify(params)).digest('hex');
}

@Injectable()
export class EvidencesService {
  constructor(
    private readonly evidencesRepository: EvidencesRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly ledgerWriterService: LedgerWriterService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(eventId?: string, user?: AuthenticatedUser) {
    const evidences = await this.evidencesRepository.findMany(eventId);
    return user ? this.authorizationScopeService.filterByOrganization(user, evidences) : evidences;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const evidence = await this.evidencesRepository.findById(id);
    if (!evidence) {
      throw new NotFoundException('Evidence not found.');
    }
    if (user && this.authorizationScopeService.filterByOrganization(user, [evidence]).length === 0) {
      throw new NotFoundException('Evidence not found.');
    }

    return evidence;
  }

  async create(dto: CreateEventEvidenceDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertOrganizationScope(user, dto.organizationId);
    }
    const organization = await this.prisma.company.findUnique({
      where: { id: dto.organizationId },
      select: { id: true, isActive: true },
    });
    if (!organization || !organization.isActive) {
      throw new NotFoundException('Company not found or inactive.');
    }

    const event = await this.prisma.operationalEvent.findUnique({
      where: { id: dto.eventId },
      select: {
        id: true,
        organizationId: true,
        evidenceRequired: true,
        status: true,
      },
    });
    if (!event) {
      throw new NotFoundException('Operational event not found.');
    }
    if (event.organizationId !== dto.organizationId) {
      throw new NotFoundException('Operational event does not belong to this company.');
    }

    const capturedAt = new Date(dto.capturedAt);
    const hash = buildEvidenceHash({
      eventId: dto.eventId,
      evidenceType: dto.evidenceType,
      capturedAt: capturedAt.toISOString(),
      fileUrl: dto.fileUrl,
      gpsLat: dto.gpsLat,
      gpsLng: dto.gpsLng,
      deviceId: dto.deviceId,
    });

    return this.prisma.$transaction(async (tx) => {
      const evidence = await tx.eventEvidence.create({
        data: {
          organization: { connect: { id: dto.organizationId } },
          event: { connect: { id: dto.eventId } },
          evidenceType: dto.evidenceType,
          fileUrl: dto.fileUrl?.trim(),
          gpsLat: dto.gpsLat === undefined ? undefined : new Prisma.Decimal(dto.gpsLat.toFixed(7)),
          gpsLng: dto.gpsLng === undefined ? undefined : new Prisma.Decimal(dto.gpsLng.toFixed(7)),
          deviceId: dto.deviceId?.trim(),
          metadata: dto.metadata as Prisma.InputJsonValue | undefined,
          capturedAt,
          hash,
        },
        include: {
          organization: true,
          event: true,
        },
      });

      if (event.evidenceRequired && event.status === OperationalEventStatus.EVIDENCE_PENDING) {
        await tx.operationalEvent.update({
          where: { id: event.id },
          data: { status: OperationalEventStatus.READY },
        });
      }

      await this.ledgerWriterService.appendEventInTransaction(tx, {
        entityType: 'EVENT_EVIDENCE',
        entityId: evidence.id,
        eventType: 'EVIDENCE_CAPTURED',
        metadata: {
          eventId: evidence.eventId,
          evidenceType: evidence.evidenceType,
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'EVENT_EVIDENCE',
          entityId: evidence.id,
          action: 'EVIDENCE_CAPTURED',
          payload: {
            eventId: evidence.eventId,
            hash: evidence.hash,
          },
        },
      });

      return evidence;
    });
  }
}
