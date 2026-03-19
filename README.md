# Ciclo Plus Monorepo

Backend principal do Ciclo+ em NestJS com regras de negocio R1-R8, ledger imutavel e fluxo operacional sem mock no core.

## Setup local (producao-like)

1. Instale dependencias

```bash
pnpm install --force
```

2. Suba infraestrutura local (Postgres + Redis)

```bash
pnpm infra:up
```

3. Gere cliente Prisma, aplique migracoes e seed

```bash
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
```

4. Valide backend completo (apps + packages sem mock)

```bash
pnpm build
pnpm test
pnpm verify:backend:prod
```

5. Rodar API

```bash
pnpm --filter @ciclo-plus/api-core dev
```

API base: `http://localhost:3000/api`

6. Rodar portais web (cada app com servidor HTTP real)

```bash
pnpm web:franqueadora:start
pnpm web:franquia:start
pnpm web:fornecedor:start
pnpm web:produtor:start
pnpm web:tecnico:start
pnpm web:logistica:start
pnpm web:cliente:start
```

7. Subir stack completa em container (gateway + api + worker + web + db + redis)

```bash
pnpm infra:up:full
pnpm infra:logs:full
```

8. Subir stack de producao com `.env.production`

```bash
pnpm verify:prod:preflight
pnpm infra:prod:up
pnpm db:migrate:deploy:prod
pnpm db:seed:prod
```

Se voce ja possui PostgreSQL local com credenciais diferentes, ajuste `DATABASE_URL` em `.env` antes de rodar migracoes.

## Estrutura

- `apps/api-core`: backend principal (NestJS)
- `apps/worker-events`: worker assincrono real (polling de auditoria + alertas SLA)
- `apps/web-*`: portais web operacionais (servidor HTTP + proxy API + health/readiness)
- `packages/database`: Prisma schema, migracoes e seed
- `packages/*`: dominios compartilhados (sem scripts `echo`, todos com build/lint/test reais)

## Acessos por modulo

Divisao de acesso aplicada no pacote `@ciclo-plus/auth`:

- `MPV_CICLO`
- `NEXUS`
- `PROJETO_CICLO`

Matriz de papeis e escopos:

- `SUPER_ADMIN`: acesso total (`read`, `write`, `approve`, `admin`) nos 3 modulos
- `FRANQUEADORA_ADMIN`: operacao e aprovacao em `MPV_CICLO` e `NEXUS`, leitura em `PROJETO_CICLO`
- `FRANQUIA_MANAGER`: operacao e aprovacao em `MPV_CICLO`, operacao em `NEXUS`, leitura em `PROJETO_CICLO`
- `FORNECEDOR`, `PRODUTOR`, `TECNICO`, `LOGISTICA`: operacao em `MPV_CICLO`, leitura/operacao conforme matriz em `NEXUS`, leitura em `PROJETO_CICLO`
- `CLIENTE`: operacao restrita ao fluxo de pedido em `MPV_CICLO`, leitura nos demais

Mapeamento pratico dos portais:

- `NEXUS`: `web-franqueadora`
- `PROJETO_CICLO`: `web-tecnico`
- `MPV_CICLO`: `web-franquia`, `web-fornecedor`, `web-produtor`, `web-logistica`, `web-cliente`

URLs de acesso com stack completa:

- gateway: `http://localhost:8080`
- franqueadora (NEXUS): `http://localhost:8080/franqueadora/`
- franquia: `http://localhost:8080/franquia/`
- fornecedor: `http://localhost:8080/fornecedor/`
- produtor: `http://localhost:8080/produtor/`
- tecnico (PROJETO_CICLO): `http://localhost:8080/tecnico/`
- logistica: `http://localhost:8080/logistica/`
- cliente: `http://localhost:8080/cliente/`
- API health live: `http://localhost:8080/api/health/live`
- API health ready: `http://localhost:8080/api/health/ready`
- Worker health: `http://localhost:3201/healthz`

## Backend implementado

### Fase 1 (governanca e territorio)

- `auth`, `users`, `companies`, `franchises`, `territories`
- Regras: `R1`, `R2`, `R3`

### Fase 2 (catalogo e pedidos)

- `catalog`, `pricing`, `order-routing`, `orders`
- Regra: `R8` (participacao economica)

### Fase 3 (operacao fisica)

- `inventory`, `receipts`, `pickings`, `dispatches`, `withdrawals`
- Regras: `R5`, `R6`, `R7`

### Fase 4 (rede de abastecimento e logistica)

- `suppliers`, `producers`, `technical`, `contracts`, `trips`, `tracking`, `logistics`
- Regras: `R3`, `R4`, `R7`

### Fase 5 (governanca auditavel)

- `divergences`, `approvals`, `reports`, `ledger`
- Regras: `R6`, `R7`, `R8`

## Observacao importante

O backend `api-core`, `worker-events`, os `packages/*` e os portais `web-*` estao operacionais sem scripts mock. O proximo nivel de produto agora e evolucao funcional de UX/processos de negocio por perfil (refino de fluxos e telas), nao mais fundacao tecnica.

## Operacao de producao

Documentacao operacional adicionada para o backend:

- [docs/backend-production.md](./docs/backend-production.md)
- [docs/backend-runbook.md](./docs/backend-runbook.md)
- [docs/deploy-production.md](./docs/deploy-production.md)
- [docs/go-live-checklist.md](./docs/go-live-checklist.md)
- [docs/github-publication.md](./docs/github-publication.md)

Esses documentos cobrem:

- checklist pre-deploy
- deploy e verificacao pos-deploy
- observabilidade e metricas
- backup, restore e rollback
- tratamento rapido de incidente
- subida completa da stack web + api + worker + gateway
