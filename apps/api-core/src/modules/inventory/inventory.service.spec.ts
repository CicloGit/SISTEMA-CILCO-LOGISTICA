import { BadRequestException } from '@nestjs/common';
import { InventoryMovementType, Prisma } from '@prisma/client';
import { InventoryService } from './inventory.service';

describe('InventoryService (R5)', () => {
  it('should block receipt inventory entry when document is not approved', async () => {
    const service = new InventoryService({} as never, {} as never, {} as never);
    const tx = {
      receiptDocument: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'doc-1',
          status: 'PENDING',
        }),
      },
    } as never;

    await expect(
      service.applyMovementInTransaction(tx, {
        franchiseId: 'franchise-1',
        productId: 'product-1',
        quantity: new Prisma.Decimal(10),
        movementType: InventoryMovementType.RECEIPT_IN,
        referenceType: 'RECEIPT',
        referenceId: 'receipt-1',
        documentId: 'doc-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
