export interface ProductionLot {
  id: string;
  productId: string;
  availableQuantity: number;
  availableAt: string;
}

export interface ProductionAllocation {
  lotId: string;
  quantity: number;
}

export interface ProductionAllocationResult {
  allocations: ProductionAllocation[];
  fulfilledQuantity: number;
  pendingQuantity: number;
}

export function allocateProductionLots(
  lots: ProductionLot[],
  requestedQuantity: number,
  referenceDate: Date = new Date(),
): ProductionAllocationResult {
  const eligibleLots = lots
    .filter((lot) => new Date(lot.availableAt).getTime() <= referenceDate.getTime())
    .sort(
      (left, right) =>
        new Date(left.availableAt).getTime() - new Date(right.availableAt).getTime(),
    );

  let remainingQuantity = requestedQuantity;
  const allocations: ProductionAllocation[] = [];

  for (const lot of eligibleLots) {
    if (remainingQuantity <= 0) {
      break;
    }

    const allocationQuantity = Math.min(remainingQuantity, lot.availableQuantity);
    if (allocationQuantity <= 0) {
      continue;
    }

    allocations.push({
      lotId: lot.id,
      quantity: allocationQuantity,
    });

    remainingQuantity -= allocationQuantity;
  }

  return {
    allocations,
    fulfilledQuantity: requestedQuantity - remainingQuantity,
    pendingQuantity: Math.max(0, remainingQuantity),
  };
}
