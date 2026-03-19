import { BadRequestException, Injectable } from '@nestjs/common';
import { DocumentStatus, InventoryMovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthorizationScopeService } from '../auth/authorization-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { InventoryMovementsQueryDto } from './dto/inventory-movements-query.dto';
import { InventoryRepository } from './inventory.repository';

@Injectable()
export class InventoryService {
  constructor(
    private readonly inventoryRepository: InventoryRepository,
    private readonly authorizationScopeService: AuthorizationScopeService,
    private readonly prisma: PrismaService,
  ) {}

  async findBalancesByFranchise(franchiseId: string, user: AuthenticatedUser) {
    await this.authorizationScopeService.assertFranchiseScope(user, franchiseId);
    return this.inventoryRepository.findBalancesByFranchise(franchiseId);
  }

  async findMovements(query: InventoryMovementsQueryDto, user: AuthenticatedUser) {
    if (query.franchiseId) {
      await this.authorizationScopeService.assertFranchiseScope(user, query.franchiseId);
    }
    return this.inventoryRepository.findMovements(query);
  }

  async applyMovementInTransaction(
    tx: Prisma.TransactionClient,
    input: {
      franchiseId: string;
      productId: string;
      quantity: Prisma.Decimal | number;
      movementType: InventoryMovementType;
      referenceType: string;
      referenceId: string;
      documentId?: string;
      routeCode?: string;
      responsibleName?: string;
      actorUserId?: string;
    },
  ) {
    const quantity = input.quantity instanceof Prisma.Decimal ? input.quantity : this.toQuantity(input.quantity);
    if (quantity.lte(0)) {
      throw new BadRequestException('Quantity must be greater than zero.');
    }

    if (input.movementType === InventoryMovementType.RECEIPT_IN) {
      await this.assertReceiptDocumentApproved(tx, input.documentId);
    }

    if (input.movementType === InventoryMovementType.DISPATCH_OUT) {
      if (!input.routeCode || !input.routeCode.trim()) {
        throw new BadRequestException('Dispatch movement requires routeCode.');
      }
      if (!input.responsibleName || !input.responsibleName.trim()) {
        throw new BadRequestException('Dispatch movement requires responsibleName.');
      }
    }

    const currentBalance = await tx.inventoryBalance.upsert({
      where: {
        franchiseId_productId: {
          franchiseId: input.franchiseId,
          productId: input.productId,
        },
      },
      update: {},
      create: {
        franchiseId: input.franchiseId,
        productId: input.productId,
        availableQty: new Prisma.Decimal(0),
        reservedQty: new Prisma.Decimal(0),
      },
    });

    let availableQty = new Prisma.Decimal(currentBalance.availableQty);
    let reservedQty = new Prisma.Decimal(currentBalance.reservedQty);

    switch (input.movementType) {
      case InventoryMovementType.RECEIPT_IN:
        availableQty = availableQty.add(quantity);
        break;
      case InventoryMovementType.PICKING_RESERVE:
        if (availableQty.lt(quantity)) {
          throw new BadRequestException('Insufficient available stock for reservation.');
        }
        availableQty = availableQty.sub(quantity);
        reservedQty = reservedQty.add(quantity);
        break;
      case InventoryMovementType.PICKING_RELEASE:
        if (reservedQty.lt(quantity)) {
          throw new BadRequestException('Insufficient reserved stock for release.');
        }
        reservedQty = reservedQty.sub(quantity);
        availableQty = availableQty.add(quantity);
        break;
      case InventoryMovementType.DISPATCH_OUT:
      case InventoryMovementType.WITHDRAWAL_OUT:
        if (reservedQty.lt(quantity)) {
          throw new BadRequestException('Insufficient reserved stock for outbound movement.');
        }
        reservedQty = reservedQty.sub(quantity);
        break;
      default:
        throw new BadRequestException('Unsupported inventory movement.');
    }

    await tx.inventoryBalance.update({
      where: {
        franchiseId_productId: {
          franchiseId: input.franchiseId,
          productId: input.productId,
        },
      },
      data: {
        availableQty,
        reservedQty,
      },
    });

    return tx.inventoryMovement.create({
      data: {
        franchiseId: input.franchiseId,
        productId: input.productId,
        movementType: input.movementType,
        quantity,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        documentId: input.documentId,
        routeCode: input.routeCode?.trim(),
        responsibleName: input.responsibleName?.trim(),
        actorUserId: input.actorUserId,
      },
    });
  }

  private async assertReceiptDocumentApproved(
    tx: Prisma.TransactionClient,
    documentId?: string,
  ): Promise<void> {
    if (!documentId) {
      throw new BadRequestException('Receipt inventory entry requires approved document.');
    }

    const document = await tx.receiptDocument.findUnique({
      where: { id: documentId },
      select: { id: true, status: true },
    });

    if (!document || document.status !== DocumentStatus.APPROVED) {
      throw new BadRequestException('Document must be approved before inventory entry (R5).');
    }
  }

  private toQuantity(value: number): Prisma.Decimal {
    return new Prisma.Decimal(value.toFixed(3));
  }
}
