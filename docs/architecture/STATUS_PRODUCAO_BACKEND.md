# Status de Producao - Backend Ciclo+

Data de referencia: 10/03/2026

## Ja configurado

- Monorepo com `pnpm` (scripts raiz usando execucao direta por workspace, sem dependencia operacional de `turbo run`).
- API `NestJS` (`apps/api-core`) com modulos core de Fase 1 a Fase 5.
- Regras R1-R8 mapeadas no dominio backend.
- Prisma schema completo com entidades de:
  - governanca territorial
  - pedidos/catalogo/precos
  - estoque/operacao fisica
  - fornecedores/produtores/logistica
  - contratos/visitas/divergencias/aprovacoes
  - ledger/auditoria
- Migracao inicial versionada:
  - `packages/database/prisma/migrations/20260310150000_init/migration.sql`
  - `packages/database/prisma/migrations/migration_lock.toml`
- Scripts de banco:
  - `db:generate`
  - `db:migrate:deploy`
  - `db:migrate:status`
  - `db:seed`
- Infra local em container:
  - `infra/docker/docker-compose.yml` (Postgres + Redis)
  - `infra/docker/docker-compose.full.yml` (gateway + api + worker + web + postgres + redis)
  - `infra/docker/Dockerfile.workspace`
  - `infra/docker/nginx/fullstack.conf`
  - `infra/scripts/local-up.ps1`
  - `infra/scripts/local-down.ps1`
- Seed com dados reais de base incluindo Fase 5 (`producer_profile`, `technical_visit`, `contract`, `divergence`, `approval`).
- `apps/worker-events` implementado com polling de auditoria, alertas SLA e health endpoints (`/healthz`, `/readyz`).
- `apps/web-*` operacionais com servidor HTTP real, rotas por perfil, proxy para API e health/readiness.
- `packages/*` sem scripts `echo` (todos com `build/lint/test` reais via `tsc`).
- Matriz de acesso por modulo implementada em `packages/auth`:
  - `MPV_CICLO`
  - `NEXUS`
  - `PROJETO_CICLO`
  - validacao por papeis/escopos com funcoes `canAccess`, `ensureAccess`, `divideAccessByModule`
- API com health checks:
  - `GET /api/health/live`
  - `GET /api/health/ready`

## Validacoes executadas no workspace

- `pnpm --filter @ciclo-plus/database exec prisma generate` OK
- `pnpm db:migrate:deploy` OK
- `pnpm db:seed` OK
- `pnpm db:migrate:status` OK (`Database schema is up to date`)
- SQL de validacao OK (`Company=6`, `Contract=1`, `Divergence=1`, `Approval=2`)
- `pnpm --filter @ciclo-plus/api-core build` OK
- `pnpm --filter @ciclo-plus/api-core test` OK
- `pnpm --filter @ciclo-plus/web-franqueadora start` (subida do portal) OK
- `pnpm build` OK
- `pnpm test` OK
- `pnpm verify:backend:prod` OK

## O que ainda falta para publicacao completa do sistema

- Evolucao de UX e processos detalhados por perfil (funcionalidades de negocio avancadas por tela).
- Pipeline de deploy cloud (K8s/GitOps), observabilidade distribuida e politicas SRE ainda nao materializados em IaC.
- Segredos de producao (`DATABASE_URL`, `JWT_SECRET`, credenciais externas) devem ser provisionados em cofre/KMS.

## Procedimento de subida local sem mock (stack completa)

1. `pnpm install --force`
2. `pnpm infra:up:full`
3. `pnpm db:generate`
4. `pnpm db:migrate:deploy`
5. `pnpm db:seed`
6. Acessar `http://localhost:8080` (gateway)

## Criterio atual

Core tecnico completo (api + worker + web + pacotes): pronto para continuidade DEV/homologacao sem mock.
Publicacao enterprise completa: pendente de deploy cloud governado, observabilidade distribuida e hardening SRE.
