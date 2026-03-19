import { UserRole } from '@prisma/client';

export const ADMIN_ONLY_ROLES: UserRole[] = [UserRole.PLATFORM_ADMIN];

export const ALL_AUTHENTICATED_ROLES: UserRole[] = Object.values(UserRole);

export const FRANCHISE_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
];

export const SUPPLIER_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.SUPPLIER_OPERATOR,
];

export const PRODUCER_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.PRODUCER_OPERATOR,
];

export const TECHNICAL_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.TECHNICIAN,
];

export const LOGISTICS_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.LOGISTICS_OPERATOR,
];

export const CUSTOMER_PORTAL_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.CUSTOMER,
];

export const OPERATIONS_REPORT_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
  UserRole.SUPPLIER_OPERATOR,
  UserRole.PRODUCER_OPERATOR,
  UserRole.TECHNICIAN,
  UserRole.LOGISTICS_OPERATOR,
  UserRole.CUSTOMER,
];

export const COMPLIANCE_REPORT_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.TECHNICIAN,
  UserRole.PRODUCER_OPERATOR,
  UserRole.LOGISTICS_OPERATOR,
];

export const MASTER_REPORT_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.TECHNICIAN,
];

export const FINANCIAL_REPORT_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.SUPPLIER_OPERATOR,
];

export const ORDER_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
  UserRole.CUSTOMER,
];

export const CONTRACT_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.SUPPLIER_OPERATOR,
  UserRole.PRODUCER_OPERATOR,
];

export const DIVERGENCE_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
  UserRole.TECHNICIAN,
  UserRole.PRODUCER_OPERATOR,
];

export const APPROVAL_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.TECHNICIAN,
];

export const EVENT_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
  UserRole.SUPPLIER_OPERATOR,
  UserRole.PRODUCER_OPERATOR,
  UserRole.TECHNICIAN,
  UserRole.LOGISTICS_OPERATOR,
];

export const EVIDENCE_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.TECHNICIAN,
  UserRole.PRODUCER_OPERATOR,
];

export const SETTLEMENT_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.SUPPLIER_OPERATOR,
];

export const SUPPLY_ACCESS_ROLES: UserRole[] = [
  UserRole.PLATFORM_ADMIN,
  UserRole.FRANCHISE_MANAGER,
  UserRole.FRANCHISE_OPERATOR,
  UserRole.SUPPLIER_OPERATOR,
  UserRole.PRODUCER_OPERATOR,
];
