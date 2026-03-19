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

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'TECHNICIAN'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-tecnico',
  module: 'conformidade-tecnica',
  audience: 'tecnico',
  routes: ['/agenda', '/visitas', '/divergencias', '/aprovacoes', '/compliance'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Visitas tecnicas', path: 'technical/visits' },
  { label: 'Divergencias', path: 'divergences' },
  { label: 'Aprovacoes', path: 'approvals' },
  { label: 'Relatorio compliance', path: 'reports/compliance' },
  { label: 'Relatorio master', path: 'reports/master' },
  { label: 'Eventos operacionais', path: 'events' },
  { label: 'Evidencias', path: 'evidences' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/agenda',
    title: 'Agenda Tecnica',
    description: 'Visao resumida da agenda tecnica e do volume atual de visitas e aprovacoes.',
    dataSourcePaths: ['technical/visits', 'approvals'],
    layout: {
      heroTitle: 'Agenda e fila tecnica',
      heroDescription: 'Organize o dia de campo, acompanhe aprovacoes pendentes e mantenha a operacao tecnica priorizada pelo que vence primeiro.',
      worklistTitle: 'Pendencias do tecnico',
      worklistDescription: 'Itens que pedem decisao ou execucao tecnica imediata na sua agenda.',
      emptyWorklistMessage: 'Nao ha visitas nem aprovacoes pedindo acao imediata agora.',
      sourceTitle: 'Leituras da agenda e do fluxo tecnico',
      sourceDescription: 'Visitas e aprovacoes que sustentam a organizacao da fila tecnica do dia.',
    },
  },
  {
    route: '/visitas',
    title: 'Visitas Tecnicas',
    description: 'Acompanhamento das visitas, execucao em campo e fechamento tecnico.',
    dataSourcePaths: ['technical/visits', 'events', 'evidences'],
    layout: {
      heroTitle: 'Execucao em campo',
      heroDescription: 'Acompanhe visitas abertas, avance etapas da execucao e confirme o fechamento tecnico com contexto operacional completo.',
      worklistTitle: 'Visitas em andamento',
      worklistDescription: 'Fila de visitas que ainda dependem de acao em campo, fechamento ou evidencia.',
      emptyWorklistMessage: 'Nao ha visitas abertas exigindo acao com os filtros atuais.',
      sourceTitle: 'Visitas, eventos e evidencias',
      sourceDescription: 'Base de apoio para entender cada visita, seus marcos operacionais e a trilha de evidencia.',
    },
  },
  {
    route: '/divergencias',
    title: 'Divergencias Tecnicas',
    description: 'Monitoramento de divergencias, evidencias e pontos de nao conformidade.',
    dataSourcePaths: ['divergences', 'reports/compliance', 'events'],
    layout: {
      heroTitle: 'Tratamento de divergencias',
      heroDescription: 'Classifique desvios, avance revisoes e reduza nao conformidades com apoio de eventos e sinais de compliance.',
      worklistTitle: 'Divergencias para tratar',
      worklistDescription: 'Fila de desvios abertos ou em revisao que exigem decisao tecnica.',
      emptyWorklistMessage: 'Nao ha divergencias abertas ou em revisao para tratar agora.',
      sourceTitle: 'Contexto de nao conformidade',
      sourceDescription: 'Divergencias, compliance e eventos que ajudam a decidir o proximo passo tecnico.',
    },
    actions: [
      {
        id: 'resolve-divergence',
        label: 'Atualizar divergencia',
        path: '/divergences/{id}/status',
        method: 'PATCH',
        priority: 'primary',
        group: 'Pendencias Tecnicas',
        description: 'Move a divergencia para revisao, aprovada, rejeitada ou resolvida.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'divergences',
          allowedStatuses: ['OPEN', 'UNDER_REVIEW'],
          helperText: 'Disponivel para divergencias abertas ou em revisao.',
        },
        fields: [
          {
            name: 'id',
            label: 'Divergencia',
            required: true,
            optionsSource: {
              sourcePath: 'divergences',
              allowedStatuses: ['OPEN', 'UNDER_REVIEW'],
              labelField: 'code',
              emptyLabel: 'Selecione a divergencia',
              detailsFields: [
                { field: 'code', label: 'Codigo' },
                { field: 'status', label: 'Status' },
                { field: 'severity', label: 'Severidade' },
                { field: 'entityType', label: 'Entidade' },
              ],
            },
          },
          {
            name: 'status',
            label: 'Novo status',
            type: 'select',
            required: true,
            options: [
              { label: 'UNDER_REVIEW', value: 'UNDER_REVIEW' },
              { label: 'APPROVED', value: 'APPROVED' },
              { label: 'REJECTED', value: 'REJECTED' },
              { label: 'RESOLVED', value: 'RESOLVED' },
            ],
          },
          { name: 'resolutionNotes', label: 'Notas', type: 'textarea', placeholder: 'Resumo da decisao tecnica' },
        ],
      },
    ],
  },
  {
    route: '/aprovacoes',
    title: 'Aprovacoes Tecnicas',
    description: 'Fila de aprovacoes, decisoes pendentes e trilha operacional do fluxo tecnico.',
    dataSourcePaths: ['approvals', 'events', 'reports/master'],
    allowedRoles: ['PLATFORM_ADMIN', 'TECHNICIAN'],
    layout: {
      heroTitle: 'Mesa de decisao tecnica',
      heroDescription: 'Conduza aprovacoes pendentes com visibilidade de contexto, risco e historico operacional do item analisado.',
      worklistTitle: 'Aprovacoes pendentes',
      worklistDescription: 'Itens da fila tecnica aguardando decisao formal do responsavel.',
      emptyWorklistMessage: 'Nao ha aprovacoes pendentes para decidir nesta visao.',
      sourceTitle: 'Apoio a decisao tecnica',
      sourceDescription: 'Aprovacoes, eventos e relatorio master para sustentar a decisao tecnica com mais contexto.',
    },
    actions: [
      {
        id: 'decide-approval',
        label: 'Decidir aprovacao',
        path: '/approvals/{id}/decision',
        method: 'PATCH',
        priority: 'primary',
        group: 'Pendencias Tecnicas',
        description: 'Aprova, rejeita ou cancela um item pendente da fila tecnica.',
        includeActorUserId: true,
        actorFieldName: 'decidedByUserId',
        availability: {
          sourcePath: 'approvals',
          allowedStatuses: ['PENDING'],
          helperText: 'Disponivel apenas para aprovacoes pendentes.',
        },
        fields: [
          {
            name: 'id',
            label: 'Aprovacao',
            required: true,
            optionsSource: {
              sourcePath: 'approvals',
              allowedStatuses: ['PENDING'],
              labelField: 'id',
              emptyLabel: 'Selecione a aprovacao',
              detailsFields: [
                { field: 'status', label: 'Status' },
                { field: 'entityType', label: 'Tipo do item' },
                { field: 'entityId', label: 'Item relacionado' },
              ],
            },
          },
          {
            name: 'status',
            label: 'Decisao',
            type: 'select',
            required: true,
            options: [
              { label: 'APPROVED', value: 'APPROVED' },
              { label: 'REJECTED', value: 'REJECTED' },
              { label: 'CANCELLED', value: 'CANCELLED' },
            ],
          },
          { name: 'comments', label: 'Comentarios', type: 'textarea', placeholder: 'Justificativa da decisao' },
        ],
      },
    ],
  },
  {
    route: '/compliance',
    title: 'Compliance Tecnico',
    description: 'Consolidado tecnico com foco em risco, evidencias e saude operacional.',
    dataSourcePaths: ['reports/compliance', 'reports/master', 'evidences', 'events'],
    allowedRoles: ['PLATFORM_ADMIN', 'TECHNICIAN'],
    layout: {
      heroTitle: 'Radar de compliance tecnico',
      heroDescription: 'Leia risco, evidencia e sinais de degradacao tecnica para agir antes que a operacao saia do padrao esperado.',
      worklistTitle: 'Pontos tecnicos sob risco',
      worklistDescription: 'Fila resumida das pendencias com maior impacto em conformidade e evidencias.',
      emptyWorklistMessage: 'Sem pendencias tecnicas criticas de compliance neste momento.',
      sourceTitle: 'Sinais de risco e evidencia',
      sourceDescription: 'Leituras consolidadas de compliance, master, eventos e evidencias para acompanhamento tecnico.',
    },
  },
];
