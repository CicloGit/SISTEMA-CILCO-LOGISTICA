# Backend Runbook

Runbook curto para operacao do backend em incidente.

## 1. API fora do ar

Verificar:

- `GET /api/health/live`
- `GET /api/health/ready`
- logs do `api-core`

Acao:

1. confirmar `DATABASE_URL`
2. confirmar `JWT_SECRET` e `API_CORS_ORIGINS`
3. confirmar conectividade com banco
4. reiniciar `api-core`

## 2. Worker parado ou atrasado

Verificar:

- `GET /healthz`
- `GET /readyz`
- `GET /metrics`

Sinais:

- `failureCount` crescente
- `skippedRunCount` crescente
- `lastSuccessAt` muito antigo

Acao:

1. revisar logs do worker
2. confirmar acesso ao banco
3. confirmar webhook externo, se houver
4. verificar arquivo de checkpoint em `WORKER_CHECKPOINT_FILE`
5. reiniciar `worker-events`

## 3. Backlog operacional aumentando

Verificar:

- `lastPendingApprovals`
- `lastOpenDivergences`
- `notificationsSent`

Acao:

1. validar se o worker esta rodando regularmente
2. confirmar se as notificacoes externas estao chegando
3. confirmar se nao houve crescimento de erros 5xx na API

## 4. Excesso de 429

Verificar:

- `GET /api/health/metrics`
- rotas com maior volume

Acao:

1. confirmar se trafego e legitimo
2. ajustar `API_RATE_LIMIT_MAX` e `API_RATE_LIMIT_WINDOW_MS` se necessario
3. planejar rate limit distribuido se houver multiplas replicas

## 5. Rollback rapido

1. interromper deploy atual
2. voltar imagem/artefato anterior do `api-core`
3. voltar imagem/artefato anterior do `worker-events`
4. validar health
5. se schema ja tiver mudado e a app anterior ficar incompatível, restaurar backup do banco
