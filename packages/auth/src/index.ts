export type PlatformModule = 'MPV_CICLO' | 'NEXUS' | 'PROJETO_CICLO';

export type AccessScope = 'read' | 'write' | 'approve' | 'admin';

export type PlatformRole =
  | 'SUPER_ADMIN'
  | 'FRANQUEADORA_ADMIN'
  | 'FRANQUIA_MANAGER'
  | 'FORNECEDOR'
  | 'PRODUTOR'
  | 'TECNICO'
  | 'LOGISTICA'
  | 'CLIENTE';

export interface AccessRequest {
  role: PlatformRole;
  module: PlatformModule;
  scope: AccessScope;
}

export interface AccessUser {
  id: string;
  role: PlatformRole;
  modules: PlatformModule[];
}

const ALL_SCOPES: AccessScope[] = ['read', 'write', 'approve', 'admin'];

const ROLE_MATRIX: Record<PlatformRole, Record<PlatformModule, AccessScope[]>> = {
  SUPER_ADMIN: {
    MPV_CICLO: ALL_SCOPES,
    NEXUS: ALL_SCOPES,
    PROJETO_CICLO: ALL_SCOPES,
  },
  FRANQUEADORA_ADMIN: {
    MPV_CICLO: ['read', 'write', 'approve'],
    NEXUS: ['read', 'write', 'approve'],
    PROJETO_CICLO: ['read'],
  },
  FRANQUIA_MANAGER: {
    MPV_CICLO: ['read', 'write', 'approve'],
    NEXUS: ['read', 'write'],
    PROJETO_CICLO: ['read'],
  },
  FORNECEDOR: {
    MPV_CICLO: ['read', 'write'],
    NEXUS: ['read'],
    PROJETO_CICLO: ['read'],
  },
  PRODUTOR: {
    MPV_CICLO: ['read', 'write'],
    NEXUS: ['read'],
    PROJETO_CICLO: ['read'],
  },
  TECNICO: {
    MPV_CICLO: ['read', 'write'],
    NEXUS: ['read', 'write'],
    PROJETO_CICLO: ['read'],
  },
  LOGISTICA: {
    MPV_CICLO: ['read', 'write'],
    NEXUS: ['read', 'write'],
    PROJETO_CICLO: ['read'],
  },
  CLIENTE: {
    MPV_CICLO: ['read', 'write'],
    NEXUS: ['read'],
    PROJETO_CICLO: ['read'],
  },
};

export function listScopesForRole(role: PlatformRole, module: PlatformModule): AccessScope[] {
  return ROLE_MATRIX[role][module];
}

export function canAccess(request: AccessRequest): boolean {
  const scopes = listScopesForRole(request.role, request.module);
  return scopes.includes(request.scope);
}

export function divideAccessByModule(users: AccessUser[]): Record<PlatformModule, AccessUser[]> {
  return {
    MPV_CICLO: users.filter((user) => user.modules.includes('MPV_CICLO')),
    NEXUS: users.filter((user) => user.modules.includes('NEXUS')),
    PROJETO_CICLO: users.filter((user) => user.modules.includes('PROJETO_CICLO')),
  };
}

export function ensureAccess(request: AccessRequest): void {
  if (!canAccess(request)) {
    throw new Error(
      `Access denied: role ${request.role} cannot ${request.scope} in module ${request.module}`,
    );
  }
}
