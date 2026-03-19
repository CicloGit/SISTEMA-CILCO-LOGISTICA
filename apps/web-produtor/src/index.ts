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

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'PRODUCER_OPERATOR'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-produtor',
  module: 'producao',
  audience: 'produtor',
  routes: ['/perfil', '/oferta-produtiva', '/visitas-tecnicas', '/relatorios', '/conformidade'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Perfis produtores', path: 'producers/profiles' },
  { label: 'Contratos', path: 'contracts' },
  { label: 'Visitas tecnicas', path: 'technical/visits' },
  { label: 'Divergencias', path: 'divergences' },
  { label: 'Relatorio compliance', path: 'reports/compliance' },
  { label: 'Eventos operacionais', path: 'events' },
  { label: 'Evidencias', path: 'evidences' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/perfil',
    title: 'Perfil do Produtor',
    description: 'Visao do perfil operacional, contratos e posicionamento do produtor na rede.',
    dataSourcePaths: ['producers/profiles', 'contracts'],
    layout: {
      heroTitle: 'Perfil operacional do produtor',
      heroDescription: 'Acompanhe sua posicao na rede, contratos ativos e os pontos que impactam a operacao produtiva.',
      worklistTitle: 'Pendencias contratuais e de perfil',
      worklistDescription: 'Itens que pedem ajuste de contrato ou acompanhamento operacional do produtor.',
      emptyWorklistMessage: 'Nao ha pendencias abertas de perfil ou contrato neste momento.',
      sourceTitle: 'Base operacional do produtor',
      sourceDescription: 'Perfis e contratos para leitura rapida da situacao atual do produtor na rede.',
    },
    actions: [
      {
        id: 'update-contract-status',
        label: 'Atualizar contrato',
        path: '/contracts/{id}/status',
        method: 'PATCH',
        priority: 'primary',
        group: 'Governanca Contratual',
        description: 'Atualiza o status de um contrato do produtor dentro do fluxo permitido.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'contracts',
          allowedStatuses: ['DRAFT', 'ACTIVE', 'SUSPENDED'],
          helperText: 'Disponivel para contratos em rascunho, ativos ou suspensos.',
        },
        fields: [
          {
            name: 'id',
            label: 'Contrato',
            required: true,
            optionsSource: {
              sourcePath: 'contracts',
              allowedStatuses: ['DRAFT', 'ACTIVE', 'SUSPENDED'],
              labelField: 'contractNumber',
              emptyLabel: 'Selecione o contrato',
              detailsFields: [
                { field: 'contractNumber', label: 'Contrato' },
                { field: 'status', label: 'Status' },
                { field: 'type', label: 'Tipo' },
                { field: 'franchiseId', label: 'Franquia vinculada' },
              ],
            },
          },
          {
            name: 'status',
            label: 'Novo status',
            type: 'select',
            required: true,
            options: [
              { label: 'ACTIVE', value: 'ACTIVE' },
              { label: 'SUSPENDED', value: 'SUSPENDED' },
              { label: 'TERMINATED', value: 'TERMINATED' },
              { label: 'EXPIRED', value: 'EXPIRED' },
              { label: 'REJECTED', value: 'REJECTED' },
            ],
          },
          { name: 'notes', label: 'Notas', type: 'textarea', placeholder: 'Resumo da alteracao contratual' },
          { name: 'endDate', label: 'Data final', type: 'date' },
        ],
      },
    ],
  },
  {
    route: '/oferta-produtiva',
    title: 'Oferta Produtiva',
    description: 'Leitura da capacidade produtiva e conexoes contratuais do produtor.',
    dataSourcePaths: ['producers/profiles', 'contracts', 'events'],
    layout: {
      heroTitle: 'Capacidade e oferta produtiva',
      heroDescription: 'Entenda o que o produtor consegue entregar, como isso se conecta aos contratos e onde estao os sinais operacionais relevantes.',
      worklistTitle: 'Ajustes da oferta',
      worklistDescription: 'Pendencias que impactam disponibilidade produtiva, contrato ou conexao com a rede.',
      emptyWorklistMessage: 'Sem ajustes imediatos na oferta produtiva com os filtros atuais.',
      sourceTitle: 'Capacidade, contratos e sinais da operacao',
      sourceDescription: 'Leituras de perfil, contrato e evento para apoiar a conducao da oferta produtiva.',
    },
  },
  {
    route: '/visitas-tecnicas',
    title: 'Visitas Tecnicas',
    description: 'Acompanhamento das visitas, evidencias e execucao de campo.',
    dataSourcePaths: ['technical/visits', 'evidences', 'events'],
    layout: {
      heroTitle: 'Acompanhamento de visitas tecnicas',
      heroDescription: 'Organize a execucao em campo, acompanhe evidencias e conclua visitas com mais contexto operacional.',
      worklistTitle: 'Visitas do produtor',
      worklistDescription: 'Itens de visita tecnica que pedem inicio, conclusao ou revisao de campo.',
      emptyWorklistMessage: 'Nao ha visitas pendentes de acao para este produtor agora.',
      sourceTitle: 'Campo, evidencia e historico tecnico',
      sourceDescription: 'Visitas, eventos e evidencias que ajudam a acompanhar a execucao tecnica do produtor.',
    },
    actions: [
      {
        id: 'start-technical-visit',
        label: 'Iniciar visita',
        path: '/technical/visits/{id}/start',
        method: 'POST',
        priority: 'primary',
        group: 'Execucao Tecnica',
        description: 'Marca o inicio operacional de uma visita tecnica.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'technical/visits',
          allowedStatuses: ['SCHEDULED'],
          helperText: 'Disponivel apenas para visitas agendadas.',
        },
        fields: [
          {
            name: 'id',
            label: 'Visita',
            required: true,
            optionsSource: {
              sourcePath: 'technical/visits',
              allowedStatuses: ['SCHEDULED'],
              emptyLabel: 'Selecione a visita',
              detailsFields: [
                { field: 'status', label: 'Status' },
                { field: 'scheduledAt', label: 'Agendada para' },
                { field: 'technicalCompanyId', label: 'Equipe tecnica' },
              ],
            },
          },
          { name: 'startedAt', label: 'Inicio', type: 'datetime-local' },
        ],
      },
      {
        id: 'complete-technical-visit',
        label: 'Concluir visita',
        path: '/technical/visits/{id}/complete',
        method: 'POST',
        priority: 'primary',
        group: 'Execucao Tecnica',
        description: 'Fecha a visita tecnica com resumo de campo.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'technical/visits',
          allowedStatuses: ['IN_PROGRESS'],
          helperText: 'Disponivel apenas para visitas em andamento.',
        },
        fields: [
          {
            name: 'id',
            label: 'Visita',
            required: true,
            optionsSource: {
              sourcePath: 'technical/visits',
              allowedStatuses: ['IN_PROGRESS'],
              emptyLabel: 'Selecione a visita',
              detailsFields: [
                { field: 'status', label: 'Status' },
                { field: 'startedAt', label: 'Iniciada em' },
                { field: 'technicalCompanyId', label: 'Equipe tecnica' },
              ],
            },
          },
          { name: 'completedAt', label: 'Conclusao', type: 'datetime-local' },
          { name: 'summary', label: 'Resumo', type: 'textarea', placeholder: 'Resumo tecnico da visita' },
        ],
      },
    ],
  },
  {
    route: '/relatorios',
    title: 'Relatorios do Produtor',
    description: 'Consolidado de operacao, visitas e sinais relevantes para o produtor.',
    dataSourcePaths: ['technical/visits', 'divergences', 'reports/compliance'],
    layout: {
      heroTitle: 'Leitura consolidada do produtor',
      heroDescription: 'Cruze visitas, divergencias e compliance para entender o momento operacional do produtor sem sair da rota.',
      worklistTitle: 'Pontos de atencao do produtor',
      worklistDescription: 'Fila resumida dos itens que merecem acompanhamento prioritario no ambiente produtivo.',
      emptyWorklistMessage: 'Sem pontos criticos adicionais para o produtor nesta visao.',
      sourceTitle: 'Consolidados e sinais tecnicos',
      sourceDescription: 'Leituras consolidadas que ajudam a interpretar desempenho, visitas e conformidade do produtor.',
    },
  },
  {
    route: '/conformidade',
    title: 'Conformidade do Produtor',
    description: 'Painel de divergencias, evidencias e compliance tecnico-operacional.',
    dataSourcePaths: ['divergences', 'reports/compliance', 'evidences', 'events'],
    allowedRoles: ['PLATFORM_ADMIN', 'PRODUCER_OPERATOR'],
    layout: {
      heroTitle: 'Conformidade tecnico-operacional',
      heroDescription: 'Acompanhe divergencias, evidencias e sinais de compliance para agir antes que o risco afete a operacao produtiva.',
      worklistTitle: 'Pendencias de conformidade',
      worklistDescription: 'Itens com impacto em risco, evidencia e padrao tecnico do produtor.',
      emptyWorklistMessage: 'Nao ha pendencias de conformidade abertas para este produtor agora.',
      sourceTitle: 'Divergencias, evidencias e compliance',
      sourceDescription: 'Base tecnica para acompanhar nao conformidades e a qualidade operacional do produtor.',
    },
  },
];
