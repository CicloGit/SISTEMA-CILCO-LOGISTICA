# Backend Production Guide

Guia operacional do backend `api-core` + `worker-events` para ambiente de producao.

## Escopo

Este guia cobre:

- preparo de ambiente
- checklist pre-deploy
- deploy
- verificacao pos-deploy
- observabilidade
- backup e restore
- rollback

## Componentes obrigatorios

- `postgres`
- `api-core`
- `worker-events`
- `gateway` ou proxy reverso equivalente

`redis` pode permanecer no stack para evolucoes futuras, mas hoje o backend endurecido depende principalmente de `postgres`, `api-core` e `worker-events`.

## Variaveis obrigatorias

Minimo para producao:

- `NODE_ENV=production`
- `DATABASE_URL`
- `JWT_SECRET`
- `PORT`
- `API_CORS_ORIGINS`
- `API_TRUST_PROXY=true` quando houver proxy reverso
- `API_RATE_LIMIT_WINDOW_MS`
- `API_RATE_LIMIT_MAX`
- `WORKER_NAME`
- `WORKER_POLL_INTERVAL_MS`
- `WORKER_BATCH_SIZE`
- `WORKER_ALERT_THRESHOLD_HOURS`
- `WORKER_HEALTH_PORT`
- `WORKER_NOTIFY_MAX_ATTEMPTS`
- `WORKER_NOTIFY_BACKOFF_MS`
- `WORKER_CHECKPOINT_FILE`

Regras importantes:

- `JWT_SECRET` nao pode usar valor default em producao
- `API_CORS_ORIGINS` nao pode ser `*` em producao
- `WORKER_WEBHOOK_URL`, se usado, deve ser `https`

## Checklist Pre-Deploy

1. Validar dependencias e build:
   - `pnpm build`
2. Validar testes:
   - `pnpm test`
   - `pnpm verify:backend:prod`
3. Confirmar migracoes pendentes:
   - `pnpm db:migrate:status`
4. Confirmar `DATABASE_URL` do ambiente alvo
5. Confirmar `JWT_SECRET` e `API_CORS_ORIGINS`
6. Confirmar pasta persistente do worker para `WORKER_CHECKPOINT_FILE`
7. Confirmar politica de backup do banco antes de aplicar migracoes

## Deploy

### Fluxo recomendado

1. Aplicar migracoes:

```bash
pnpm db:migrate:deploy
```

2. Subir ou atualizar `api-core`
3. Aguardar health:

- `GET /api/health/live`
- `GET /api/health/ready`

4. Subir ou atualizar `worker-events`
5. Validar health do worker:

- `GET /healthz`
- `GET /readyz`

### Stack containerizada

Para stack completa:

```bash
pnpm infra:up:full
pnpm infra:logs:full
```

## Verificacao Pos-Deploy

API:

- `GET /api/health/live`
- `GET /api/health/ready`
- `GET /api/health/metrics`
- `GET /api/health/metrics/prometheus`

Worker:

- `GET /healthz`
- `GET /readyz`
- `GET /metrics`
- `GET /metrics/prometheus`

Validacoes minimas:

- `health/live` retorna `ok`
- `health/ready` retorna `ready`
- `worker /readyz` retorna `ready` apos o primeiro ciclo
- metricas da API mostram requests sendo contabilizados
- metricas do worker mostram `runCount` crescente sem crescimento anormal de `failureCount`

## Observabilidade

### API

A API agora registra:

- `requestId` por request
- logs estruturados de request
- logs estruturados de erro
- metricas internas por rota/status

### Worker

O worker agora registra:

- startup estruturado
- falha de ciclo
- falha de webhook
- metricas de execucao, backlog e notificacao
- checkpoint persistido em arquivo

## Backup e Restore

### Backup minimo

1. backup do banco Postgres
2. backup da pasta de checkpoint/estado do worker

Itens persistentes relevantes:

- banco Postgres
- `.worker-state/`
- `.portal-telemetry/` quando os portais estiverem no mesmo ambiente

### Restore minimo

1. restaurar banco
2. restaurar `.worker-state/`
3. subir `api-core`
4. validar `/api/health/ready`
5. subir `worker-events`
6. validar `/readyz`

## Rollback

### Aplicacao

Rollback de aplicacao:

1. voltar imagem/artefato do `api-core`
2. voltar imagem/artefato do `worker-events`
3. validar health e metricas

### Banco

Rollback de banco exige cuidado maior:

- preferir migracoes forward-only
- se a release falhar depois de `migrate deploy`, restaurar backup consistente do banco
- alinhar rollback do app com schema restaurado

## Sinais de alerta

Investigar imediatamente se ocorrer:

- `health/ready` degradado
- `failureCount` do worker crescendo
- `skippedRunCount` do worker crescendo continuamente
- `lastPendingApprovals` ou `lastOpenDivergences` crescendo sem queda
- muitos `429` da API em rotas criticas

## Pendencias conhecidas

Ainda recomendadas para proximo nivel:

- rate limit distribuido
- tracing e metricas externas
- fila robusta para o worker
- backup automatizado e restore ensaiado
- e2e HTTP completo com adapter web instalado
