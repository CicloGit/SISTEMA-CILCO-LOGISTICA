# Plano de Construcao Ciclo+ (Regras Estritas)

## 1. Regras inegociaveis do projeto

1. Venda online nunca exclui franquia.
2. Toda venda deve estar vinculada a uma franquia responsavel pelo territorio.
3. Distribuicao fisica deve respeitar malha territorial.
4. Fornecedor e produtor abastecem a rede, sem bypass direto da rede.
5. Estoque so entra oficialmente com evento validado + documento fiscal aceito.
6. Entrega e retirada sempre geram trilha imutavel (ledger).
7. Toda movimentacao logistica relevante registra peso, rota, horario e responsavel.
8. Participacoes economicas da venda devem ser distribuidas por papel de cada agente.

## 2. Tecnologia recomendada (estado da arte, 2026)

### Plataforma
- Monorepo: `pnpm + Turborepo`
- Linguagem: `TypeScript` fim-a-fim
- Backend: `NestJS` modular + arquitetura hexagonal
- Frontend: `Next.js (App Router)` por portal

### Dados e eventos
- Banco principal: `PostgreSQL 16+` (com `PostGIS` para territorio/roteamento)
- ORM: `Prisma`
- Cache e filas curtas: `Redis`
- Event streaming/auditoria operacional: `Kafka` (ou `Redpanda` self-host)
- Workflow de longa duracao (pedido/logistica): `Temporal`
- Ledger imutavel: hash encadeado em tabela append-only + assinatura digital

### Seguranca e operacao
- AuthN/AuthZ: `Keycloak` (OIDC/OAuth2, RBAC e ABAC)
- Observabilidade: `OpenTelemetry + Prometheus + Grafana + Loki + Tempo`
- API gateway: `Kong` ou `Envoy`
- CI/CD: `GitHub Actions` + deploy em Kubernetes (AKS/EKS/GKE) com GitOps
- Segredo e chave: `Vault` (ou KMS gerenciado)

## 3. Arquitetura-alvo por contexto

- `api-core`: orquestracao, regras territoriais, transacao de pedidos, governanca
- `worker-events`: consumidores Kafka/Temporal (assentos de estoque, tracking, reconciliacao)
- `packages/database`: schema Prisma, migracoes e seeds
- `packages/rules-engine`: motor de decisao (roteamento, prioridade, fallback)
- `packages/ledger`: hash chain, validacao de integridade e trilha de auditoria
- Portais web:
  - franqueadora (governanca da rede)
  - franquia (operacao fisica local)
  - fornecedor (abastecimento)
  - produtor (oferta produtiva)
  - tecnico (conformidade)
  - logistica (coleta/entrega/tracking)
  - cliente (marketplace + pedidos)

## 4. Plano por fases

## Fase 0 - Fundacao (1-2 semanas)

Entregas:
- baseline de arquitetura, CI/CD, ambientes `dev/hml/prod`
- observabilidade minima (logs, traces, metrics)
- padrao de modulo NestJS (controller/service/repository/policy)
- contrato de eventos (schema registry)

Criterio de aceite:
- build/test/lint em pipeline
- deploy automatizado em ambiente de homologacao

## Fase 1 - Governanca + Territorio + Identidade (2-3 semanas)

Entregas:
- modulos: `auth`, `users`, `companies`, `franchises`, `territories`
- regra de vinculacao obrigatoria pedido -> territorio -> franquia
- cadastro e priorizacao de franquia por territorio (fallback)

Regras cobertas:
- R1, R2, R3

Criterio de aceite:
- nenhum pedido pode ser criado sem territorio resolvido ou fallback explicito
- auditoria de mudanca de territorio/franquia ativa

## Fase 2 - Catalogo, Preco e Pedido (2-3 semanas)

Entregas:
- modulos: `catalog`, `pricing`, `orders`, `order-routing`
- marketplace cliente + backoffice franqueadora/franquia
- motor de roteamento inicial por CEP/territorio/SLA/custo

Regras cobertas:
- R1, R2, R3, R8

Criterio de aceite:
- toda venda online sai com franquia responsavel definida
- distribuicao de participacao economica calculada e auditavel

## Fase 3 - Estoque e Operacao Fisica (3-4 semanas)

Entregas:
- modulos: `inventory`, `receipts`, `pickings`, `dispatches`, `withdrawals`
- entrada de estoque com validacao documental
- trilha operacional completa: recebimento -> separacao -> expedicao -> retirada/entrega

Regras cobertas:
- R5, R6, R7

Criterio de aceite:
- impossivel movimentar estoque sem evento valido
- impossivel concluir entrega/retirada sem ledger de evento

## Fase 4 - Fornecedor, Produtor, Tecnico e Logistica (4-5 semanas)

Entregas:
- modulos: `suppliers`, `producers`, `technical`, `contracts`, `logistics`, `trips`, `tracking`
- integracao de origem de produto (fornecedor/produtor) com proibicao de bypass
- tracking de rota/peso/horario/responsavel

Regras cobertas:
- R3, R4, R7

Criterio de aceite:
- venda com origem externa sempre passa por malha da rede
- toda viagem possui trilha de telemetria e custo

## Fase 5 - Ledger, Divergencias e Relatorios (2-3 semanas)

Entregas:
- modulos: `ledger`, `divergences`, `approvals`, `reports`
- fechamento auditavel ponta a ponta
- dashboards executivos por franqueadora, franquia, fornecedor, produtor, logistica

Regras cobertas:
- R6, R7, R8

Criterio de aceite:
- reprocessamento de auditoria reconstrui 100% da linha de eventos
- divergencias geram workflow de aprovacao rastreavel

## Fase 6 - Endurecimento para producao (2 semanas)

Entregas:
- testes de carga e caos
- politicas de seguranca, LGPD, backup e DR
- SLO/SLI/SLA por servico e runbooks operacionais

Criterio de aceite:
- RTO/RPO documentado e validado
- cobertura de testes criticos >= 80% (dominio de pedidos/estoque/ledger)

## 5. Matriz regra -> implementacao obrigatoria

- R1/R2/R3:
  - `order-routing` bloqueia conclusao sem franquia responsavel
  - constraint de banco para vinculo territorial
- R4:
  - politicas em `rules-engine` impedem fulfillment fora da rede
- R5:
  - `inventory` aceita entrada so com NF/evento validado
- R6:
  - `ledger` append-only + hash do evento anterior
- R7:
  - entidades de tracking exigem peso/rota/horario/responsavel
- R8:
  - motor de participacao economica com memoria de calculo auditavel

## 6. Sequencia imediata de execucao (proximo ciclo)

1. Congelar contrato de dados (Prisma) para Fase 1 e Fase 2.
2. Implementar `companies`, `franchises`, `territories` com testes de regra territorial.
3. Implementar `orders` + `order-routing` com bloqueios de regra R1-R3.
4. Implementar `inventory` + `receipts` com validacao documental (R5).
5. Ligar `ledger` em todos os eventos criticos (R6/R7).

## 7. Definicao de pronto de cada modulo

- testes unitarios e integracao passando
- contrato OpenAPI atualizado
- eventos publicados e consumidos com idempotencia
- logs estruturados + tracing
- regra de negocio mapeada para pelo menos 1 teste de aceitacao
- sem mock em fluxo core de producao
