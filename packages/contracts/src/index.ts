export type ContractStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'TERMINATED'
  | 'EXPIRED';

export interface ContractSnapshot {
  id: string;
  partyAId: string;
  partyBId: string;
  startDate: string;
  endDate: string;
  status: ContractStatus;
}

const CONTRACT_STATUS_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'TERMINATED'],
  PENDING_APPROVAL: ['ACTIVE', 'TERMINATED'],
  ACTIVE: ['SUSPENDED', 'TERMINATED', 'EXPIRED'],
  SUSPENDED: ['ACTIVE', 'TERMINATED', 'EXPIRED'],
  TERMINATED: [],
  EXPIRED: [],
};

export function nextContractStatuses(current: ContractStatus): ContractStatus[] {
  return CONTRACT_STATUS_TRANSITIONS[current];
}

export function canTransitionContractStatus(
  current: ContractStatus,
  next: ContractStatus,
): boolean {
  return nextContractStatuses(current).includes(next);
}

export function isContractExpired(
  contract: ContractSnapshot,
  referenceDate: Date = new Date(),
): boolean {
  const endDate = new Date(contract.endDate);
  return endDate.getTime() < referenceDate.getTime();
}
