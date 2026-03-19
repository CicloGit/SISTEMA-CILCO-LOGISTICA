export type CoreModule = 'MPV_CICLO' | 'NEXUS' | 'PROJETO_CICLO';

export type AccessScope = 'read' | 'write' | 'approve' | 'admin';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'FRANQUEADORA_ADMIN'
  | 'FRANQUIA_MANAGER'
  | 'FORNECEDOR'
  | 'PRODUTOR'
  | 'TECNICO'
  | 'LOGISTICA'
  | 'CLIENTE';

export interface AccessGrant {
  module: CoreModule;
  resource: string;
  scopes: AccessScope[];
}

export interface UserIdentity {
  id: string;
  email: string;
  role: UserRole;
  companyId?: string;
  franchiseId?: string;
  grants?: AccessGrant[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditEnvelope<TPayload = unknown> {
  id: string;
  eventType: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  payload: TPayload;
}

export type Nullable<T> = T | null;
