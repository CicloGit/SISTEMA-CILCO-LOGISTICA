import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  DocumentStatus,
  InventoryMovementType,
  OperationalEventStatus,
  OperationalRiskLevel,
  Prisma,
  ReceiptStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryService } from '../inventory/inventory.service';
import { CreateReceiptDto } from './dto/create-receipt.dto';
import { RejectReceiptDto } from './dto/reject-receipt.dto';
import { ValidateReceiptDto } from './dto/validate-receipt.dto';
import { ReceiptsRepository } from './receipts.repository';

@Injectable()
export class ReceiptsService {
  constructor(
    private readonly receiptsRepository: ReceiptsRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly inventoryService: InventoryService,
    private readonly prisma: PrismaService,
  ) {}

  async findMany(user?: AuthenticatedUser) {
    const receipts = await this.receiptsRepository.findMany();
    return user ? this.authorizationScopeService.filterFranchiseOwned(user, receipts) : receipts;
  }

  async findById(id: string, user?: AuthenticatedUser) {
    const receipt = await this.receiptsRepository.findById(id);
    if (!receipt) {
      throw new NotFoundException('Receipt not found.');
    }
    if (user && this.authorizationScopeService.filterFranchiseOwned(user, [receipt]).length === 0) {
      throw new NotFoundException('Receipt not found.');
    }

    return receipt;
  }

  async create(dto: CreateReceiptDto, user?: AuthenticatedUser) {
    if (user) {
      await this.authorizationScopeService.assertFranchiseScope(user, dto.franchiseId);
    }
    await this.assertFranchiseActive(dto.franchiseId);
    await this.assertIssuerCompany(dto.issuerCompanyId);
    await this.assertProductsActive(dto.items.map((item) => item.productId));

    const normalizedDocumentNumber = dto.documentNumber.trim().toUpperCase();
    const existingDocument = await this.receiptsRepository.findByDocumentNumber(normalizedDocumentNumber);
    if (existingDocument) {
      throw new ConflictException('Receipt document already exists.');
    }

    const receipt = await this.receiptsRepository.create({
      document: {
        documentNumber: normalizedDocumentNumber,
        franchise: { connect: { id: dto.franchiseId } },
        issuerCompany: dto.issuerCompanyId ? { connect: { id: dto.issuerCompanyId } } : undefined,
        status: DocumentStatus.PENDING,
        payload: dto.payload as Prisma.InputJsonValue | undefined,
      },
      receipt: {
        franchise: { connect: { id: dto.franchiseId } },
        status: ReceiptStatus.PENDING,
        items: {
          create: dto.items.map((item) => {
            const quantity = this.toQuantity(item.quantity);
            const unitCost = this.toMoney(item.unitCost);
            return {
              product: { connect: { id: item.productId } },
              quantity,
              unitCost,
              totalCost: unitCost.mul(quantity).toDecimalPlaces(2),
            };
          }),
        },
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        entityType: 'RECEIPT',
        entityId: receipt.id,
        action: 'RECEIPT_CREATED',
        actorUserId: dto.actorUserId,
        payload: {
          documentId: receipt.documentId,
          franchiseId: receipt.franchiseId,
          itemsCount: receipt.items.length,
        },
      },
    });

    await this.prisma.operationalEvent.create({
      data: {
        organization: { connect: { id: receipt.franchise.companyId } },
        aggregateType: 'RECEIPT',
        aggregateId: receipt.id,
        eventType: 'RECEIPT_CREATED',
        previousState: null,
        nextState: receipt.status,
        triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
        riskLevel: OperationalRiskLevel.MEDIUM,
        evidenceRequired: false,
        status: OperationalEventStatus.READY,
        payload: {
          documentId: receipt.documentId,
          itemsCount: receipt.items.length,
        },
      },
    });

    return receipt;
  }

  async validate(id: string, dto: ValidateReceiptDto, user?: AuthenticatedUser) {
    const receipt = await this.findById(id, user);
    if (receipt.status !== ReceiptStatus.PENDING) {
      throw new BadRequestException('Only pending receipts can be validated.');
    }

    return this.prisma.$transaction(async (tx) => {
      const document = await tx.receiptDocument.update({
        where: { id: receipt.documentId },
        data: {
          status: DocumentStatus.APPROVED,
          validatedAt: new Date(),
        },
      });

      for (const item of receipt.items) {
        await this.inventoryService.applyMovementInTransaction(tx, {
          franchiseId: receipt.franchiseId,
          productId: item.productId,
          quantity: item.quantity,
          movementType: InventoryMovementType.RECEIPT_IN,
          referenceType: 'RECEIPT',
          referenceId: receipt.id,
          documentId: document.id,
          actorUserId: dto.actorUserId,
        });
      }

      const updatedReceipt = await tx.receipt.update({
        where: { id: receipt.id },
        data: {
          status: ReceiptStatus.VALIDATED,
          validatedAt: new Date(),
        },
        include: {
          franchise: true,
          document: true,
          items: { include: { product: true } },
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'RECEIPT',
          entityId: updatedReceipt.id,
          action: 'RECEIPT_VALIDATED',
          actorUserId: dto.actorUserId,
          payload: {
            documentId: updatedReceipt.documentId,
            franchiseId: updatedReceipt.franchiseId,
            status: updatedReceipt.status,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updatedReceipt.franchise.companyId } },
          aggregateType: 'RECEIPT',
          aggregateId: updatedReceipt.id,
          eventType: 'RECEIPT_VALIDATED',
          previousState: receipt.status,
          nextState: updatedReceipt.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.HIGH,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            documentId: updatedReceipt.documentId,
            status: updatedReceipt.status,
          },
        },
      });

      return updatedReceipt;
    });
  }

  async reject(id: string, dto: RejectReceiptDto, user?: AuthenticatedUser) {
    const receipt = await this.findById(id, user);
    if (receipt.status !== ReceiptStatus.PENDING) {
      throw new BadRequestException('Only pending receipts can be rejected.');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.receiptDocument.update({
        where: { id: receipt.documentId },
        data: {
          status: DocumentStatus.REJECTED,
        },
      });

      const updatedReceipt = await tx.receipt.update({
        where: { id: receipt.id },
        data: {
          status: ReceiptStatus.REJECTED,
        },
        include: {
          franchise: true,
          document: true,
          items: { include: { product: true } },
        },
      });

      await tx.auditEvent.create({
        data: {
          entityType: 'RECEIPT',
          entityId: updatedReceipt.id,
          action: 'RECEIPT_REJECTED',
          actorUserId: dto.actorUserId,
          payload: {
            reason: dto.reason,
            documentId: updatedReceipt.documentId,
          },
        },
      });

      await tx.operationalEvent.create({
        data: {
          organization: { connect: { id: updatedReceipt.franchise.companyId } },
          aggregateType: 'RECEIPT',
          aggregateId: updatedReceipt.id,
          eventType: 'RECEIPT_REJECTED',
          previousState: receipt.status,
          nextState: updatedReceipt.status,
          triggeredByUser: dto.actorUserId ? { connect: { id: dto.actorUserId } } : undefined,
          riskLevel: OperationalRiskLevel.HIGH,
          evidenceRequired: false,
          status: OperationalEventStatus.READY,
          payload: {
            reason: dto.reason,
            documentId: updatedReceipt.documentId,
          },
        },
      });

      return updatedReceipt;
    });
  }

  private async assertFranchiseActive(franchiseId: string): Promise<void> {
    const franchise = await this.prisma.franchise.findUnique({
      where: { id: franchiseId },
      select: { id: true, active: true },
    });

    if (!franchise || !franchise.active) {
      throw new NotFoundException('Franchise not found or inactive.');
    }
  }

  private async assertIssuerCompany(issuerCompanyId?: string): Promise<void> {
    if (!issuerCompanyId) {
      return;
    }

    const company = await this.prisma.company.findUnique({
      where: { id: issuerCompanyId },
      select: { id: true, isActive: true },
    });
    if (!company || !company.isActive) {
      throw new NotFoundException('Issuer company not found or inactive.');
    }
  }

  private async assertProductsActive(productIds: string[]): Promise<void> {
    const uniqueIds = [...new Set(productIds)];
    const products = await this.prisma.product.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      select: { id: true },
    });

    if (products.length !== uniqueIds.length) {
      throw new NotFoundException('One or more products not found or inactive.');
    }
  }

  private toQuantity(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(3));
  }

  private toMoney(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(2));
  }
}
