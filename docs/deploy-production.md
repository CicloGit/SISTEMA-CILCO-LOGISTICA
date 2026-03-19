# Deploy De Producao

Este guia fecha a subida da stack completa em ambiente de producao controlada usando Docker Compose.

## 1. Preparar ambiente

1. Copie [`.env.production.example`](../.env.production.example) para `.env.production`.
2. Troque obrigatoriamente:
   - `DATABASE_URL`
   - `JWT_SECRET`
   - `POSTGRES_PASSWORD`
   - `PORTAL_SESSION_SECRET`
   - `PORTAL_PUBLIC_URLS_JSON`
3. Ajuste dominios reais:
   - `API_BASE_URL`
   - `API_CORS_ORIGINS`
   - `GATEWAY_PORT`

## 2. Build e validacao local antes da subida

```bash
pnpm install --force
pnpm env:check:prod
pnpm verify:prod:preflight
```

## 3. Subir a stack

```bash
pnpm infra:prod:up
```

## 4. Aplicar migracoes

Com a stack no ar:

```bash
pnpm db:migrate:deploy:prod
pnpm db:seed:prod
```

## 5. Verificacao pos-deploy

Validar:

- gateway: `http://SEU_HOST:${GATEWAY_PORT}`
- api live: `http://SEU_HOST:${GATEWAY_PORT}/api/health/live`
- api ready: `http://SEU_HOST:${GATEWAY_PORT}/api/health/ready`
- worker health: `http://SEU_HOST:${WORKER_HEALTH_PORT}/healthz`
- worker metrics: `http://SEU_HOST:${WORKER_HEALTH_PORT}/metrics`

Rotas principais:

- `/franqueadora/`
- `/franquia/`
- `/fornecedor/`
- `/produtor/`
- `/tecnico/`
- `/logistica/`
- `/cliente/`

## 6. Operacao basica

Ver logs:

```bash
pnpm infra:prod:logs
```

Parar stack:

```bash
pnpm infra:prod:down
```

Atualizar stack:

```bash
pnpm infra:prod:up
```

## 7. Observacoes de producao

- Rode o gateway atras de HTTPS real.
- Mantenha `PORTAL_SECURE_COOKIES=true` em producao.
- Nao use os secrets padrao do exemplo.
- O arquivo `PORTAL_PUBLIC_URLS_JSON` deve apontar para os URLs publicos reais dos portais.
- O worker continua em modelo de polling endurecido; para escala maior, evoluir para fila robusta.
