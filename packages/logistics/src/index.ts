export type ShipmentMode = 'MOTORBIKE' | 'VAN' | 'TRUCK' | 'REFRIGERATED_TRUCK';

export interface ShipmentOrder {
  id: string;
  weightKg: number;
  distanceKm: number;
  coldChain: boolean;
}

export function chooseShipmentMode(order: ShipmentOrder): ShipmentMode {
  if (order.coldChain) {
    return 'REFRIGERATED_TRUCK';
  }

  if (order.weightKg <= 15 && order.distanceKm <= 20) {
    return 'MOTORBIKE';
  }

  if (order.weightKg <= 400) {
    return 'VAN';
  }

  return 'TRUCK';
}

export function estimateFreight(order: ShipmentOrder, mode: ShipmentMode = chooseShipmentMode(order)): number {
  const baseByMode: Record<ShipmentMode, number> = {
    MOTORBIKE: 12,
    VAN: 40,
    TRUCK: 95,
    REFRIGERATED_TRUCK: 150,
  };

  const perKmByMode: Record<ShipmentMode, number> = {
    MOTORBIKE: 0.85,
    VAN: 1.8,
    TRUCK: 3.2,
    REFRIGERATED_TRUCK: 4.4,
  };

  const perKgByMode: Record<ShipmentMode, number> = {
    MOTORBIKE: 0.05,
    VAN: 0.08,
    TRUCK: 0.12,
    REFRIGERATED_TRUCK: 0.16,
  };

  return (
    baseByMode[mode] + order.distanceKm * perKmByMode[mode] + order.weightKg * perKgByMode[mode]
  );
}
