# Go-Live Checklist

Checklist operacional para a entrada em producao da stack `ciclo-plus`.

## 1. Antes da janela

- confirmar acesso ao host de producao
- confirmar `docker` e `docker compose` instalados
- confirmar presenca de [`.env.production`](../.env.production)
- confirmar que `JWT_SECRET`, `POSTGRES_PASSWORD` e `PORTAL_SESSION_SECRET` nao usam valores de exemplo
- confirmar dominios reais em `API_BASE_URL`, `API_CORS_ORIGINS` e `PORTAL_PUBLIC_URLS_JSON`
- confirmar proxy/HTTPS na borda
- confirmar backup atual do Postgres
- confirmar espaco em disco para imagens, volumes e logs

## 2. Preflight tecnico

Rodar no workspace:

```bash
pnpm install --force
pnpm env:check:prod
pnpm verify:prod:preflight
```

Validar:

- build de todos os apps verde
- testes do backend verdes
- smoke do pacote `ui` verde

## 3. Subida da stack

```bash
pnpm infra:prod:up
```

Depois:

```bash
pnpm db:migrate:deploy:prod
pnpm db:seed:prod
```

## 4. Verificacao imediata

Validar endpoints:

- `GET /api/health/live`
- `GET /api/health/ready`
- `GET worker /healthz`
- `GET worker /readyz`
- `GET /api/health/metrics`
- `GET worker /metrics`

Validar URLs:

- `/franqueadora/`
- `/franquia/`
- `/fornecedor/`
- `/produtor/`
- `/tecnico/`
- `/logistica/`
- `/cliente/`

## 5. Teste funcional minimo

Executar pelo menos um fluxo por perfil principal:

- franqueadora: abrir `/telemetria` e `/master`
- franquia: abrir fila operacional e carregar uma rota com dados
- tecnico: abrir agenda/compliance e validar autenticacao
- logistica: abrir viagens e tracking
- fornecedor: abrir abastecimento
- produtor: abrir visitas/contratos
- cliente: abrir portal e autenticar

## 6. Primeira hora de operacao

Monitorar:

- `pnpm infra:prod:logs`
- erros 5xx no gateway ou na API
- aumento de `failureCount` no worker
- aumento continuo de `skippedRunCount`
- health degradado
- cookies de sessao funcionando nos portais

## 7. Critérios de aceite

Considerar go-live bem-sucedido quando:

- `health/live` e `health/ready` da API estao `ok`
- worker responde `healthz` e `readyz`
- todos os portais principais carregam
- login funciona
- pelo menos um fluxo operacional por portal responde sem erro critico
- logs nao mostram falha sistemica repetitiva

## 8. Rollback rapido

Se houver falha critica:

1. registrar horario e sintoma
2. coletar logs do `gateway`, `api-core` e `worker-events`
3. parar a stack:

```bash
pnpm infra:prod:down
```

4. restaurar ultima versao estavel
5. se necessario, restaurar backup do banco conforme [backend-runbook.md](./backend-runbook.md)

## 9. Pos go-live

- registrar versao implantada
- registrar horario de subida
- registrar responsavel pela liberacao
- registrar pendencias observadas na primeira hora
