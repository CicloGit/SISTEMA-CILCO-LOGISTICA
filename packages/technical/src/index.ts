export type ChecklistStatus = 'OK' | 'WARNING' | 'CRITICAL';

export interface TechnicalChecklistItem {
  id: string;
  label: string;
  status: ChecklistStatus;
  mandatory: boolean;
}

export interface TechnicalVisitSummary {
  totalItems: number;
  okItems: number;
  warningItems: number;
  criticalItems: number;
  closable: boolean;
}

export function summarizeChecklist(items: TechnicalChecklistItem[]): TechnicalVisitSummary {
  const okItems = items.filter((item) => item.status === 'OK').length;
  const warningItems = items.filter((item) => item.status === 'WARNING').length;
  const criticalItems = items.filter((item) => item.status === 'CRITICAL').length;

  return {
    totalItems: items.length,
    okItems,
    warningItems,
    criticalItems,
    closable: canCloseVisit(items),
  };
}

export function canCloseVisit(items: TechnicalChecklistItem[]): boolean {
  return !items.some((item) => item.mandatory && item.status === 'CRITICAL');
}
