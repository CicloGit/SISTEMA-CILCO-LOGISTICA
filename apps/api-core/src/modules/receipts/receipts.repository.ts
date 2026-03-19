import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';

@Injectable()
export class ReceiptsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany() {
    return this.prisma.receipt.findMany({
      include: {
        franchise: true,
        document: true,
        items: { include: { product: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  findById(id: string) {
    return this.prisma.receipt.findUnique({
      where: { id },
      include: {
        franchise: true,
        document: true,
        items: { include: { product: true } },
      },
    });
  }

  findByDocumentNumber(documentNumber: string) {
    return this.prisma.receiptDocument.findUnique({
      where: { documentNumber },
    });
  }

  create(data: {
    document: Prisma.ReceiptDocumentCreateInput;
    receipt: Omit<Prisma.ReceiptCreateInput, 'document'>;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const document = await tx.receiptDocument.create({
        data: data.document,
      });

      return tx.receipt.create({
        data: {
          ...data.receipt,
          document: {
            connect: { id: document.id },
          },
        },
        include: {
          franchise: true,
          document: true,
          items: { include: { product: true } },
        },
      });
    });
  }
}
