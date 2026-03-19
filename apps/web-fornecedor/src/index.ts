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

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'SUPPLIER_OPERATOR'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-fornecedor',
  module: 'abastecimento',
  audience: 'fornecedor',
  routes: ['/ofertas', '/pedidos-abastecimento', '/contratos', '/relatorios', '/financeiro'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Ofertas', path: 'suppliers/offers' },
  { label: 'Pedidos de abastecimento', path: 'suppliers/supply-requests' },
  { label: 'Contratos', path: 'contracts' },
  { label: 'Relatorio operacional', path: 'reports/operations' },
  { label: 'Relatorio financeiro', path: 'reports/financial' },
  { label: 'Commissions', path: 'commissions' },
  { label: 'Eventos operacionais', path: 'events' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/ofertas',
    title: 'Ofertas do Fornecedor',
    description: 'Carteira de ofertas ativas e sinais de demanda do ecossistema.',
    dataSourcePaths: ['suppliers/offers', 'reports/operations'],
    layout: {
      heroTitle: 'Carteira de ofertas do fornecedor',
      heroDescription: 'Leia demanda, capacidade de atendimento e sinais da operacao para conduzir melhor a oferta do fornecedor.',
      worklistTitle: 'Pontos de oferta e demanda',
      worklistDescription: 'Itens que impactam disponibilidade comercial e atendimento do fornecedor.',
      emptyWorklistMessage: 'Nao ha pendencias abertas ligadas as ofertas neste momento.',
      sourceTitle: 'Ofertas e sinais de mercado',
      sourceDescription: 'Visao combinada de ofertas e operacao para orientar a carteira do fornecedor.',
    },
  },
  {
    route: '/pedidos-abastecimento',
    title: 'Pedidos de Abastecimento',
    description: 'Fluxo de solicitacoes de abastecimento e resposta operacional.',
    dataSourcePaths: ['suppliers/supply-requests', 'events'],
    layout: {
      heroTitle: 'Fila de abastecimento',
      heroDescription: 'Responda solicitacoes, acompanhe a execucao do atendimento e mantenha o abastecimento sob controle.',
      worklistTitle: 'Pedidos para responder',
      worklistDescription: 'Solicitacoes de abastecimento que aguardam aceite, rejeicao ou conclusao.',
      emptyWorklistMessage: 'Nao ha pedidos de abastecimento pendentes de resposta agora.',
      sourceTitle: 'Solicitacoes e historico operacional',
      sourceDescription: 'Pedidos e eventos associados ao abastecimento do fornecedor na rede.',
    },
    actions: [
      {
        id: 'answer-supply-request',
        label: 'Responder pedido',
        path: '/suppliers/supply-requests/{id}/status',
        method: 'PATCH',
        priority: 'primary',
        group: 'Pendencias de Abastecimento',
        description: 'Aceita, rejeita ou conclui um pedido de abastecimento vinculado ao fornecedor.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'suppliers/supply-requests',
          allowedStatuses: ['REQUESTED', 'ACCEPTED'],
          helperText: 'Use REQUESTED para aceitar/rejeitar e ACCEPTED para concluir.',
        },
        fields: [
          {
            name: 'id',
            label: 'Pedido de abastecimento',
            required: true,
            optionsSource: {
              sourcePath: 'suppliers/supply-requests',
              allowedStatuses: ['REQUESTED', 'ACCEPTED'],
              emptyLabel: 'Selecione a solicitacao',
              detailsFields: [
                { field: 'status', label: 'Status atual' },
                { field: 'originType', label: 'Origem' },
                { field: 'orderId', label: 'Pedido' },
                { field: 'targetFranchiseId', label: 'Franquia de destino' },
              ],
            },
          },
          {
            name: 'status',
            label: 'Novo status',
            type: 'select',
            required: true,
            options: [
              { label: 'ACCEPTED', value: 'ACCEPTED' },
              { label: 'REJECTED', value: 'REJECTED' },
              { label: 'FULFILLED', value: 'FULFILLED' },
            ],
          },
          { name: 'notes', label: 'Notas', type: 'textarea', placeholder: 'Contexto da resposta operacional' },
          { name: 'respondedAt', label: 'Respondido em', type: 'datetime-local' },
          { name: 'fulfilledAt', label: 'Concluido em', type: 'datetime-local' },
        ],
      },
    ],
  },
  {
    route: '/contratos',
    title: 'Contratos do Fornecedor',
    description: 'Situacao contratual, governanca e eventos associados.',
    dataSourcePaths: ['contracts', 'events'],
    allowedRoles: ['PLATFORM_ADMIN', 'SUPPLIER_OPERATOR'],
    layout: {
      heroTitle: 'Carteira contratual do fornecedor',
      heroDescription: 'Acompanhe contratos vigentes, eventos ligados a governanca e o contexto operacional da relacao com a rede.',
      worklistTitle: 'Pontos contratuais',
      worklistDescription: 'Itens que merecem acompanhamento na governanca contratual do fornecedor.',
      emptyWorklistMessage: 'Nao ha pendencias contratuais abertas para este fornecedor agora.',
      sourceTitle: 'Contratos e eventos associados',
      sourceDescription: 'Leituras contratuais e operacionais para acompanhar a relacao do fornecedor com a rede.',
    },
  },
  {
    route: '/relatorios',
    title: 'Relatorios do Fornecedor',
    description: 'Resumo operacional da carteira e da capacidade de atendimento.',
    dataSourcePaths: ['reports/operations', 'suppliers/supply-requests', 'contracts'],
    layout: {
      heroTitle: 'Consolidado operacional do fornecedor',
      heroDescription: 'Cruze relatorios, contratos e abastecimento para entender a capacidade real de atendimento do fornecedor.',
      worklistTitle: 'Sinais prioritarios da carteira',
      worklistDescription: 'Pendencias e gargalos mais relevantes para manter a carteira atendida.',
      emptyWorklistMessage: 'Sem sinais prioritarios adicionais nesta rota de relatorios.',
      sourceTitle: 'Consolidados de abastecimento',
      sourceDescription: 'Relatorios e fontes de apoio para leitura rapida da operacao do fornecedor.',
    },
  },
  {
    route: '/financeiro',
    title: 'Financeiro do Fornecedor',
    description: 'Liquidez operacional e comissoes relacionadas ao fluxo de fornecimento.',
    dataSourcePaths: ['reports/financial', 'commissions'],
    allowedRoles: ['PLATFORM_ADMIN', 'SUPPLIER_OPERATOR'],
    layout: {
      heroTitle: 'Financeiro do fornecimento',
      heroDescription: 'Leia liquidez, comissoes e pendencias financeiras para acompanhar o retorno operacional do fornecedor.',
      worklistTitle: 'Pendencias financeiras',
      worklistDescription: 'Itens financeiros que pedem acompanhamento do fornecedor na relacao com a rede.',
      emptyWorklistMessage: 'Nao ha pendencias financeiras relevantes nesta visao.',
      sourceTitle: 'Liquidez e comissoes',
      sourceDescription: 'Resumo financeiro do fornecimento com foco em settlement e comissionamento.',
    },
  },
];
