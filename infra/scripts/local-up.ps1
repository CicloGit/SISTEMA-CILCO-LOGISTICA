$ErrorActionPreference = 'Stop'

Write-Host 'Starting local infrastructure (Postgres + Redis)...'
docker compose -f infra/docker/docker-compose.yml up -d

Write-Host 'Applying Prisma migrations...'
pnpm db:migrate:deploy

Write-Host 'Seeding base data...'
pnpm db:seed

Write-Host 'Local environment is ready.'
