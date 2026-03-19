export interface SupplierOffer {
  supplierId: string;
  unitPrice: number;
  leadTimeDays: number;
  maxQuantity: number;
  qualityScore: number;
}

export function rankSupplierOffers(
  offers: SupplierOffer[],
  requestedQuantity: number,
): SupplierOffer[] {
  return offers
    .filter((offer) => offer.maxQuantity >= requestedQuantity)
    .sort((left, right) => {
      const leftScore = left.unitPrice * 0.55 + left.leadTimeDays * 0.25 - left.qualityScore * 0.2;
      const rightScore =
        right.unitPrice * 0.55 + right.leadTimeDays * 0.25 - right.qualityScore * 0.2;

      return leftScore - rightScore;
    });
}

export function selectBestSupplierOffer(
  offers: SupplierOffer[],
  requestedQuantity: number,
): SupplierOffer | null {
  return rankSupplierOffers(offers, requestedQuantity)[0] ?? null;
}
