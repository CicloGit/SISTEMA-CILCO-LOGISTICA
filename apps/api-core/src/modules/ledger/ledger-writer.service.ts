import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';

type TxOrClient = Prisma.TransactionClient | PrismaClient;

@Injectable()
export class LedgerWriterService {
  constructor(private readonly prisma: PrismaService) {}

  appendEvent(params: {
    entityType: string;
    entityId: string;
    eventType: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    return this.prisma.$transaction((tx) => this.appendEventInTransaction(tx, params));
  }

  async appendEventInTransaction(
    tx: TxOrClient,
    params: {
      entityType: string;
      entityId: string;
      eventType: string;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    const latest = await tx.ledgerEvent.findFirst({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    const previousHash = latest?.hash ?? null;
    const hashPayload = JSON.stringify({
      entityType: params.entityType,
      entityId: params.entityId,
      eventType: params.eventType,
      previousHash,
      metadata: params.metadata ?? null,
      timestamp: new Date().toISOString(),
    });
    const hash = crypto.createHash('sha256').update(hashPayload).digest('hex');

    return tx.ledgerEvent.create({
      data: {
        entityType: params.entityType,
        entityId: params.entityId,
        eventType: params.eventType,
        previousHash,
        hash,
      },
    });
  }
}
