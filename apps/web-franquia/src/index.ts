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

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'FRANCHISE_MANAGER', 'FRANCHISE_OPERATOR'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-franquia',
  module: 'operacao-franquia',
  audience: 'franquia',
  routes: ['/dashboard', '/pedidos', '/estoque', '/recebimentos', '/separacao', '/retiradas', '/logistica', '/relatorios'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Pedidos', path: 'orders' },
  { label: 'Movimentacoes estoque', path: 'inventory/movements' },
  { label: 'Recebimentos', path: 'receipts' },
  { label: 'Separacoes', path: 'pickings' },
  { label: 'Expedicoes', path: 'dispatches' },
  { label: 'Retiradas', path: 'withdrawals' },
  { label: 'Relatorio operacional', path: 'reports/operations' },
  { label: 'Relatorio financeiro', path: 'reports/financial' },
  { label: 'Settlements', path: 'settlements' },
  { label: 'Commissions', path: 'commissions' },
  { label: 'Eventos operacionais', path: 'events' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/dashboard',
    title: 'Dashboard da Franquia',
    description: 'Visao central da operacao da franquia com pedidos, estoque e execucao.',
    dataSourcePaths: ['orders', 'inventory/movements', 'reports/operations'],
    layout: {
      heroTitle: 'Centro de comando da franquia',
      heroDescription: 'Acompanhe o ritmo da unidade, enxergue gargalos de execucao e priorize a fila que impacta atendimento, estoque e entrega.',
      worklistTitle: 'Fila da unidade',
      worklistDescription: 'Pendencias acionaveis da franquia para manter atendimento, abastecimento e expedicao em dia.',
      emptyWorklistMessage: 'Nenhuma pendencia operacional aberta para a unidade com os filtros atuais.',
      sourceTitle: 'Leituras da operacao local',
      sourceDescription: 'Pedidos, estoque e sinais operacionais que sustentam a tomada de decisao da franquia.',
    },
  },
  {
    route: '/pedidos',
    title: 'Pedidos',
    description: 'Acompanhamento dos pedidos e do fluxo operacional associado.',
    dataSourcePaths: ['orders', 'events', 'reports/operations'],
  },
  {
    route: '/estoque',
    title: 'Estoque',
    description: 'Leitura de movimentacoes e saude operacional do estoque da franquia.',
    dataSourcePaths: ['inventory/movements', 'receipts', 'pickings'],
  },
  {
    route: '/recebimentos',
    title: 'Recebimentos',
    description: 'Controle de recebimentos, validacoes e entrada operacional.',
    dataSourcePaths: ['receipts', 'events'],
    layout: {
      heroTitle: 'Mesa de recebimento',
      heroDescription: 'Valide entradas, trate recusas e mantenha a conferência de mercadorias alinhada ao estoque da unidade.',
      worklistTitle: 'Recebimentos para tratar',
      worklistDescription: 'Entradas pendentes de validacao ou rejeicao com impacto direto no estoque da franquia.',
      emptyWorklistMessage: 'Nao ha recebimentos pendentes para tratar nesta unidade.',
      sourceTitle: 'Conferencia e historico de entradas',
      sourceDescription: 'Use estes registros para confirmar documentos, status e sinais operacionais ligados ao recebimento.',
    },
    actions: [
      {
        id: 'validate-receipt',
        label: 'Validar recebimento',
        path: '/receipts/{id}/validate',
        method: 'POST',
        priority: 'primary',
        group: 'Pendencias de Recebimento',
        description: 'Confirma um recebimento pendente e aplica a entrada no estoque.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'receipts',
          allowedStatuses: ['PENDING'],
          helperText: 'Disponivel apenas para recebimentos pendentes.',
        },
        fields: [
          {
            name: 'id',
            label: 'Recebimento',
            required: true,
            optionsSource: {
              sourcePath: 'receipts',
              allowedStatuses: ['PENDING'],
              emptyLabel: 'Selecione o recebimento',
              detailsFields: [
                { field: 'status', label: 'Status' },
                { field: 'document.documentNumber', label: 'Documento' },
                { field: 'franchiseId', label: 'Franquia' },
              ],
            },
          },
        ],
      },
      {
        id: 'reject-receipt',
        label: 'Rejeitar recebimento',
        path: '/receipts/{id}/reject',
        method: 'POST',
        priority: 'secondary',
        group: 'Pendencias de Recebimento',
        description: 'Rejeita um recebimento pendente com justificativa.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'receipts',
          allowedStatuses: ['PENDING'],
          helperText: 'Disponivel apenas para recebimentos pendentes.',
        },
        fields: [
          {
            name: 'id',
            label: 'Recebimento',
            required: true,
            optionsSource: {
              sourcePath: 'receipts',
              allowedStatuses: ['PENDING'],
              emptyLabel: 'Selecione o recebimento',
              detailsFields: [
                { field: 'status', label: 'Status' },
                { field: 'document.documentNumber', label: 'Documento' },
                { field: 'franchiseId', label: 'Franquia' },
              ],
            },
          },
          { name: 'reason', label: 'Motivo', type: 'textarea', required: true, placeholder: 'Explique a rejeicao' },
        ],
      },
    ],
  },
  {
    route: '/separacao',
    title: 'Separacao',
    description: 'Monitoramento do fluxo de picking, reserva e liberacao.',
    dataSourcePaths: ['pickings', 'events'],
  },
  {
    route: '/retiradas',
    title: 'Retiradas',
    description: 'Retiradas, confirmacoes e efeitos financeiros da operacao.',
    dataSourcePaths: ['withdrawals', 'settlements', 'commissions'],
    allowedRoles: ['PLATFORM_ADMIN', 'FRANCHISE_MANAGER'],
    layout: {
      heroTitle: 'Controle de retiradas',
      heroDescription: 'Feche retiradas prontas sem perder o impacto financeiro e acompanhe o que ainda depende de liberacao da unidade.',
      worklistTitle: 'Retiradas prontas',
      worklistDescription: 'Pendencias de retirada que ja podem ser confirmadas pela franquia.',
      emptyWorklistMessage: 'Nao ha retiradas prontas para confirmacao agora.',
      sourceTitle: 'Fluxo de retirada e repasse',
      sourceDescription: 'Apoio para acompanhar retiradas, settlements e comissoes vinculadas ao pedido.',
    },
    actions: [
      {
        id: 'confirm-withdrawal',
        label: 'Confirmar retirada',
        path: '/withdrawals/{id}/confirm',
        method: 'POST',
        priority: 'primary',
        group: 'Pendencias de Retirada',
        description: 'Fecha a retirada pronta e dispara os efeitos financeiros do pedido.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'withdrawals',
          allowedStatuses: ['READY'],
          helperText: 'Disponivel apenas para retiradas prontas.',
        },
        fields: [
          {
            name: 'id',
            label: 'Retirada',
            required: true,
            optionsSource: {
              sourcePath: 'withdrawals',
              allowedStatuses: ['READY'],
              labelField: 'pickupCode',
              emptyLabel: 'Selecione a retirada',
              detailsFields: [
                { field: 'pickupCode', label: 'Codigo de retirada' },
                { field: 'status', label: 'Status' },
                { field: 'responsibleName', label: 'Responsavel' },
              ],
            },
          },
          { name: 'withdrawnAt', label: 'Retirada em', type: 'datetime-local' },
        ],
      },
    ],
  },
  {
    route: '/logistica',
    title: 'Expedicao e Logistica',
    description: 'Saidas, expedicoes e eventos operacionais de entrega.',
    dataSourcePaths: ['dispatches', 'events', 'reports/operations'],
    layout: {
      heroTitle: 'Saida de mercadoria e entrega',
      heroDescription: 'Coordene expedicoes da unidade, acompanhe rotas abertas e confirme entregas sem perder visibilidade da operacao.',
      worklistTitle: 'Fila de expedicao',
      worklistDescription: 'Itens prontos para despacho ou entrega dentro da malha da franquia.',
      emptyWorklistMessage: 'Nao ha expedicoes prontas para acao imediata nesta rota.',
      sourceTitle: 'Execucao logistica da unidade',
      sourceDescription: 'Expedicoes, eventos e relatorios operacionais que ajudam a conduzir a saida e a entrega.',
    },
    actions: [
      {
        id: 'create-dispatch',
        label: 'Criar expedicao',
        path: '/dispatches',
        method: 'POST',
        priority: 'secondary',
        group: 'Operacao Logistica',
        description: 'Abre uma expedicao para um pedido com rastreabilidade fisica.',
        includeActorUserId: true,
        fields: [
          { name: 'orderId', label: 'Pedido', required: true, placeholder: 'Identificador do pedido' },
          { name: 'routeCode', label: 'Codigo da rota', required: true, placeholder: 'R-001' },
          { name: 'responsibleName', label: 'Responsavel', required: true, placeholder: 'Nome do responsavel' },
          { name: 'plannedAt', label: 'Planejado para', type: 'datetime-local', required: true },
          { name: 'grossWeightKg', label: 'Peso bruto (kg)', type: 'number', required: true, placeholder: '120.500' },
          { name: 'netWeightKg', label: 'Peso liquido (kg)', type: 'number', required: true, placeholder: '115.300' },
        ],
      },
      {
        id: 'deliver-dispatch',
        label: 'Confirmar entrega',
        path: '/dispatches/{id}/deliver',
        method: 'POST',
        priority: 'primary',
        group: 'Operacao Logistica',
        description: 'Confirma a entrega de uma expedicao e fecha o efeito operacional.',
        includeActorUserId: true,
        availability: {
          sourcePath: 'dispatches',
          allowedStatuses: ['DISPATCHED'],
          helperText: 'Disponivel apenas para expedicoes em andamento.',
        },
        fields: [
          {
            name: 'id',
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
                { field: 'responsibleName', label: 'Responsavel' },
                { field: 'trip.id', label: 'Viagem vinculada' },
              ],
            },
          },
          { name: 'deliveredAt', label: 'Entregue em', type: 'datetime-local' },
        ],
      },
    ],
  },
  {
    route: '/relatorios',
    title: 'Relatorios da Franquia',
    description: 'Resumo operacional e financeiro da unidade.',
    dataSourcePaths: ['reports/operations', 'reports/financial', 'settlements', 'commissions'],
    allowedRoles: ['PLATFORM_ADMIN', 'FRANCHISE_MANAGER'],
  },
];
