export interface CommerceItem {
  sku: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
}

export interface CommerceOrder {
  id: string;
  companyId: string;
  channel: 'ONLINE' | 'OFFLINE';
  items: CommerceItem[];
}

export interface CommerceTotals {
  gross: number;
  discount: number;
  net: number;
  lines: number;
}

export function calculateItemSubtotal(item: CommerceItem): number {
  const rawTotal = item.unitPrice * item.quantity;
  const discount = item.discount ?? 0;
  return Math.max(0, rawTotal - discount);
}

export function calculateOrderTotals(order: CommerceOrder): CommerceTotals {
  let gross = 0;
  let discount = 0;

  for (const item of order.items) {
    gross += item.unitPrice * item.quantity;
    discount += item.discount ?? 0;
  }

  return {
    gross,
    discount,
    net: Math.max(0, gross - discount),
    lines: order.items.length,
  };
}

export function hasStockForOrder(
  order: CommerceOrder,
  availableBySku: Record<string, number>,
): boolean {
  return order.items.every((item) => (availableBySku[item.sku] ?? 0) >= item.quantity);
}
