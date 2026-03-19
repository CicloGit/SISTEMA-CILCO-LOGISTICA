$ErrorActionPreference = 'Stop'

Write-Host 'Stopping local infrastructure...'
docker compose -f infra/docker/docker-compose.yml down

Write-Host 'Done.'
