# Deploy Local Full Stack

Data: 10/03/2026

## Objetivo

Subir todo o sistema Ciclo+ localmente com:

- gateway nginx
- api-core
- worker-events
- 7 portais web
- postgres
- redis

## Comandos

1. Instalar dependencias

```bash
pnpm install --force
```

2. Subir stack completa

```bash
pnpm infra:up:full
```

3. Aplicar banco

```bash
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
```

4. Validar backend

```bash
pnpm verify:backend:prod
```

5. Acompanhar logs

```bash
pnpm infra:logs:full
```

## Endpoints principais

- gateway: `http://localhost:8080`
- api live: `http://localhost:8080/api/health/live`
- api ready: `http://localhost:8080/api/health/ready`
- worker health: `http://localhost:3201/healthz`

Portais:

- `http://localhost:8080/franqueadora/` (NEXUS)
- `http://localhost:8080/franquia/` (MPV_CICLO)
- `http://localhost:8080/fornecedor/` (MPV_CICLO)
- `http://localhost:8080/produtor/` (MPV_CICLO)
- `http://localhost:8080/tecnico/` (PROJETO_CICLO)
- `http://localhost:8080/logistica/` (MPV_CICLO)
- `http://localhost:8080/cliente/` (MPV_CICLO)
