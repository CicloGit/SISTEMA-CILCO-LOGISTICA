export type AgroVertical =
  | 'PECUARIA'
  | 'AVES'
  | 'SUINOS'
  | 'PEIXES'
  | 'SILVICULTURA'
  | 'PLANTACOES';

export interface ProductionUnit {
  id: string;
  propertyId: string;
  vertical: AgroVertical;
  capacity: number;
  active: boolean;
}

export function isUnitOperational(unit: ProductionUnit): boolean {
  return unit.active && unit.capacity > 0;
}
