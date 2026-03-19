import type {
  PortalDataSource,
  PortalManifest,
  PortalRouteView,
  PortalUserRole,
} from '@ciclo-plus/ui';

type OperationalPortalRouteView = PortalRouteView & {
  layout?: {
    heroTitle?: string;
    heroDescription?: string;
    worklistTitle?: string;
    worklistDescription?: string;
    emptyWorklistMessage?: string;
    sourceTitle?: string;
    sourceDescription?: string;
  };
};

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'LOGISTICS_OPERATOR'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-logistica',
  module: 'logistica',
  audience: 'logistica',
  routes: ['/painel', '/viagens', '/tracking', '/ocorrencias', '/performance'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Dashboard logistica', path: 'logistics/dashboard' },
  { label: 'Viagens', path: 'trips' },
  { label: 'Expedicoes', path: 'dispatches' },
  { label: 'Relatorio operacional', path: 'reports/operations' },
  { label: 'Eventos operacionais', path: 'events' },
  { label: 'Relatorio compliance', path: 'reports/compliance' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/painel',
    title: 'Painel Logistico',
    description: 'Visao consolidada da malha logistica, expedicoes e saude operacional.',
    dataSourcePaths: ['logistics/dashboard', 'dispatches', 'reports/operations'],
    layout: {
      heroTitle: 'Torre de controle logistica',
      heroDescription: 'Centralize a malha, acompanhe o volume em campo e identifique rapidamente entregas sob risco ou com falha de integracao.',
      worklistTitle: 'Fila da malha',
      worklistDescription: 'Pendencias acionaveis que exigem decisao do operador logistico na rede atual.',
      emptyWorklistMessage: 'Nao ha pendencias criticas ou prontas para acao na malha com os filtros atuais.',
      sourceTitle: 'Leituras da malha e desempenho',
      sourceDescription: 'Indicadores e registros da rede logistica para acompanhar capacidade, throughput e saude operacional.',
    },
  },
  {
    route: '/viagens',
    title: 'Viagens',
    description: 'Acompanhamento de viagens, expedicoes e execucao logistica.',
    dataSourcePaths: ['trips', 'dispatches', 'events'],
    layout: {
      heroTitle: 'Execucao de viagens',
      heroDescription: 'Planeje, inicie e conclua viagens mantendo o vínculo com expedicoes e o estado operacional de cada rota.',
      worklistTitle: 'Viagens para executar',
      worklistDescription: 'Itens planejados ou em transito que exigem acao do operador logistico.',
      emptyWorklistMessage: 'Nao ha viagens ou expedicoes prontas para movimentacao agora.',
      sourceTitle: 'Painel de viagens e expedicoes',
      sourceDescription: 'Base operacional para ligar expedicao, viagem e evento sem perder contexto da rota.',
    },
    actions: [
      {
        id: 'create-trip',
        label: 'Criar viagem',
        path: '/trips',
        method: 'POST',
        priority: 'secondary',
        group: 'Execucao de Viagens',
        description: 'Vincula uma expedicao a uma empresa logistica, veiculo e motorista.',
        includeActorUserId: true,
        fields: [
          {
            name: 'dispatchId',
            label: 'Expedicao',
            required: true,
            optionsSource: {
              sourcePath: 'dispatches',
              allowedStatuses: ['DISPATCHED'],
              labelField: 'routeCode',
              emptyLabel: 'Selecione a expedicao',
              detailsFields: [
                { field: 'routeCode', label: 'Rota' },
                { field: 'status', label: 'Status' },
                { field: 'responsibleName', label: 'Responsavel atual' },
                { field: 'trip.id', label: 'Viagem vinculada' },
              ],
            },
          },
          { name: 'logisticsCompanyId', label: 'Empresa logistica', required: true, placeholder: 'Identificador da empresa logistica' },
          { name: 'vehiclePlate', label: 'Placa do veiculo', required: true, placeholder: 'ABC1D23' },
          { name: 'driverName', label: 'Motorista', required: true, placeholder: 'Nome do motorista' },
        ],
      },
      {
        id: 'start-trip',
        label: 'Iniciar viagem',
        path: '/trips/{id}/start',
        method: 'POST',
        priority: 'primary',
        group: 'Execucao de Viagens',
        description: 'Move a viagem planejada para em transito.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'trips',
          allowedStatuses: ['PLANNED'],
          helperText: 'Disponivel apenas para viagens planejadas.',
        },
        fields: [
          {
            name: 'id',
            label: 'Viagem',
            required: true,
            optionsSource: {
              sourcePath: 'trips',
              allowedStatuses: ['PLANNED'],
              labelField: 'routeCode',
              emptyLabel: 'Selecione a viagem',
              detailsFields: [
                { field: 'routeCode', label: 'Rota' },
                { field: 'status', label: 'Status' },
                { field: 'dispatch.id', label: 'Expedicao relacionada' },
                { field: 'dispatch.status', label: 'Status da expedicao' },
              ],
            },
          },
          { name: 'startedAt', label: 'Inicio', type: 'datetime-local' },
        ],
      },
      {
        id: 'complete-trip',
        label: 'Concluir viagem',
        path: '/trips/{id}/complete',
        method: 'POST',
        priority: 'primary',
        group: 'Execucao de Viagens',
        description: 'Fecha a viagem depois da confirmacao de entrega.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'trips',
          allowedStatuses: ['IN_TRANSIT'],
          helperText: 'Disponivel apenas para viagens em transito.',
        },
        fields: [
          {
            name: 'id',
            label: 'Viagem',
            required: true,
            optionsSource: {
              sourcePath: 'trips',
              allowedStatuses: ['IN_TRANSIT'],
              labelField: 'routeCode',
              emptyLabel: 'Selecione a viagem',
              detailsFields: [
                { field: 'routeCode', label: 'Rota' },
                { field: 'status', label: 'Status' },
                { field: 'dispatch.id', label: 'Expedicao relacionada' },
                { field: 'dispatch.status', label: 'Status da expedicao' },
              ],
            },
          },
          { name: 'finishedAt', label: 'Fim', type: 'datetime-local' },
        ],
      },
    ],
  },
  {
    route: '/tracking',
    title: 'Tracking',
    description: 'Monitoramento operacional do fluxo logistico e telemetria de eventos.',
    dataSourcePaths: ['trips', 'events'],
    layout: {
      heroTitle: 'Rastreamento de rota',
      heroDescription: 'Registre eventos de campo, acompanhe viagens ativas e mantenha a trilha operacional da entrega atualizada.',
      worklistTitle: 'Tracking para registrar',
      worklistDescription: 'Viagens elegiveis para check-in, atualizacao de posicao, ocorrencia ou confirmacao de entrega.',
      emptyWorklistMessage: 'Nao ha viagens carregadas prontas para tracking com os filtros atuais.',
      sourceTitle: 'Eventos e contexto de rastreio',
      sourceDescription: 'Viagens e eventos recentes para apoiar o registro correto de tracking em campo.',
    },
    actions: [
      {
        id: 'create-tracking',
        label: 'Registrar tracking',
        path: '/tracking/events',
        method: 'POST',
        priority: 'primary',
        group: 'Eventos de Tracking',
        description: 'Cria check-in, posicao, ocorrencia ou confirmacao de entrega para uma viagem.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'trips',
          formField: 'tripId',
          allowedStatuses: ['PLANNED', 'IN_TRANSIT'],
          helperText: 'Use uma viagem carregada na rota. Eventos de posicao e entrega ainda respeitam as regras do backend.',
        },
        fields: [
          {
            name: 'tripId',
            label: 'Viagem',
            required: true,
            optionsSource: {
              sourcePath: 'trips',
              allowedStatuses: ['PLANNED', 'IN_TRANSIT'],
              labelField: 'routeCode',
              emptyLabel: 'Selecione a viagem',
              detailsFields: [
                { field: 'routeCode', label: 'Rota' },
                { field: 'status', label: 'Status da viagem' },
                { field: 'dispatch.id', label: 'Expedicao relacionada' },
                { field: 'dispatch.status', label: 'Status da expedicao' },
              ],
            },
          },
          {
            name: 'eventType',
            label: 'Tipo de evento',
            type: 'select',
            required: true,
            options: [
              { label: 'CHECK_IN', value: 'CHECK_IN' },
              { label: 'POSITION_UPDATE', value: 'POSITION_UPDATE' },
              { label: 'OCCURRENCE', value: 'OCCURRENCE' },
              { label: 'DELIVERY_CONFIRMED', value: 'DELIVERY_CONFIRMED' },
            ],
          },
          { name: 'latitude', label: 'Latitude', type: 'number', placeholder: '-23.550520' },
          { name: 'longitude', label: 'Longitude', type: 'number', placeholder: '-46.633308' },
          { name: 'note', label: 'Observacao', type: 'textarea', placeholder: 'Detalhes do evento' },
          { name: 'occurredAt', label: 'Ocorrido em', type: 'datetime-local' },
        ],
      },
    ],
  },
  {
    route: '/ocorrencias',
    title: 'Ocorrencias',
    description: 'Leitura de eventos criticos e sinais de compliance logistica.',
    dataSourcePaths: ['events', 'reports/compliance'],
    layout: {
      heroTitle: 'Radar de ocorrencias',
      heroDescription: 'Concentre sinais criticos, desvios e alertas de compliance para agir antes que o SLA da malha degrade.',
      worklistTitle: 'Ocorrencias sob atencao',
      worklistDescription: 'Pendencias e desvios que merecem acompanhamento prioritario do time logistico.',
      emptyWorklistMessage: 'Nenhuma ocorrencia aberta exigindo acao imediata nesta visao.',
      sourceTitle: 'Sinais criticos da operacao',
      sourceDescription: 'Eventos operacionais e compliance para apoiar tratamento de risco e investigacao.',
    },
  },
  {
    route: '/performance',
    title: 'Performance Logistica',
    description: 'Resumo operacional para throughput, entregas e saude da operacao.',
    dataSourcePaths: ['reports/operations', 'logistics/dashboard', 'dispatches'],
    allowedRoles: ['PLATFORM_ADMIN', 'LOGISTICS_OPERATOR'],
    layout: {
      heroTitle: 'Desempenho da operacao logistica',
      heroDescription: 'Leia produtividade, carga em rota e estabilidade da operacao para corrigir gargalos antes que virem atraso.',
      worklistTitle: 'Pontos de atencao da performance',
      worklistDescription: 'Fila resumida do que mais pressiona a malha neste momento.',
      emptyWorklistMessage: 'Sem pontos de atencao imediata na performance atual.',
      sourceTitle: 'Indicadores e carga operacional',
      sourceDescription: 'Relatorios e leituras da malha para apoiar decisao tatica e distribuicao de esforco.',
    },
  },
];
