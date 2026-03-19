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

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-franqueadora',
  module: 'governanca',
  audience: 'franqueadora',
  routes: ['/dashboard', '/territorios', '/franquias', '/relatorios', '/master', '/financeiro', '/telemetria'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Empresas', path: 'companies' },
  { label: 'Franquias', path: 'franchises' },
  { label: 'Territorios', path: 'territories' },
  { label: 'Relatorio executivo', path: 'reports/executive' },
  { label: 'Relatorio master', path: 'reports/master' },
  { label: 'Relatorio financeiro', path: 'reports/financial' },
  { label: 'Relatorio operacional', path: 'reports/operations' },
  { label: 'Relatorio compliance', path: 'reports/compliance' },
  { label: 'Telemetria da rede', path: 'portal-telemetry/network', allowFilters: false },
  { label: 'Eventos operacionais', path: 'events' },
  { label: 'Settlements', path: 'settlements' },
  { label: 'Commissions', path: 'commissions' },
  { label: 'Aprovacoes pendentes', path: 'approvals' },
  { label: 'Divergencias', path: 'divergences' },
];

export const portalRouteViews: OperationalPortalRouteView[] = [
  {
    route: '/dashboard',
    title: 'Dashboard Franqueadora',
    description: 'Visao geral do ecossistema com acesso rapido aos indicadores centrais da rede.',
    dataSourcePaths: ['companies', 'franchises', 'territories', 'reports/executive'],
    layout: {
      heroTitle: 'Painel executivo da rede',
      heroDescription: 'Leia o ecossistema por cobertura, estrutura e saude geral para orientar decisao da franqueadora com mais rapidez.',
      worklistTitle: 'Pendencias da rede',
      worklistDescription: 'Itens acionaveis com impacto transversal na rede e na governanca central.',
      emptyWorklistMessage: 'Nao ha pendencias executivas abertas para a rede com os filtros atuais.',
      sourceTitle: 'Estrutura e indicadores centrais',
      sourceDescription: 'Empresas, franquias, territorios e consolidado executivo para leitura ampla da rede.',
    },
  },
  {
    route: '/territorios',
    title: 'Territorios e Cobertura',
    description: 'Leitura de franquias, territorios e distribuicao operacional da rede.',
    dataSourcePaths: ['territories', 'franchises', 'reports/operations'],
    layout: {
      heroTitle: 'Cobertura da rede',
      heroDescription: 'Acompanhe expansao, distribuicao e equilibrio operacional entre territorios e franquias da rede.',
      worklistTitle: 'Pontos de cobertura sob atencao',
      worklistDescription: 'Fila resumida dos itens que pedem decisao ou monitoramento na distribuicao territorial.',
      emptyWorklistMessage: 'Nao ha alertas ou pendencias relevantes de cobertura territorial nesta visao.',
      sourceTitle: 'Malha territorial e operacao',
      sourceDescription: 'Territorios, franquias e leitura operacional para analisar presenca e capacidade da rede.',
    },
  },
  {
    route: '/franquias',
    title: 'Franquias e Governanca',
    description: 'Acompanhamento da estrutura organizacional e dos pontos de governanca da franqueadora.',
    dataSourcePaths: ['companies', 'franchises', 'approvals', 'divergences'],
    allowedRoles: ['PLATFORM_ADMIN'],
    layout: {
      heroTitle: 'Governanca de franquias',
      heroDescription: 'Concentre estrutura, aprovacoes e desvios para orientar atuacao central sobre unidades e empresas da rede.',
      worklistTitle: 'Fila de governanca',
      worklistDescription: 'Itens que exigem acompanhamento direto da franqueadora em franquias e empresas da rede.',
      emptyWorklistMessage: 'Nao ha pendencias de governanca abertas nesta visao.',
      sourceTitle: 'Estrutura, aprovacoes e desvios',
      sourceDescription: 'Base de leitura para acompanhar organizacao da rede e pontos de decisao central.',
    },
  },
  {
    route: '/relatorios',
    title: 'Relatorios Consolidados',
    description: 'Consolidado executivo, operacional e de compliance para tomada de decisao.',
    dataSourcePaths: ['reports/executive', 'reports/operations', 'reports/compliance'],
    layout: {
      heroTitle: 'Leitura consolidada da rede',
      heroDescription: 'Cruze visao executiva, operacao e compliance para direcionar prioridade e capacidade de resposta da franqueadora.',
      worklistTitle: 'Sinais prioritarios nos relatorios',
      worklistDescription: 'Pendencias e pontos de atencao destacados a partir dos consolidados da rede.',
      emptyWorklistMessage: 'Nao ha sinais prioritarios adicionais vindos dos relatorios nesta rota.',
      sourceTitle: 'Consolidados para decisao',
      sourceDescription: 'Relatorios executivos, operacionais e de compliance organizados para leitura central da rede.',
    },
  },
  {
    route: '/master',
    title: 'Painel Master',
    description: 'Nucleo master com eventos operacionais, risco, evidencias e status de governanca.',
    dataSourcePaths: ['reports/master', 'events', 'divergences', 'approvals'],
    allowedRoles: ['PLATFORM_ADMIN'],
    layout: {
      heroTitle: 'Nucleo master de governanca',
      heroDescription: 'Acompanhe risco, eventos, aprovacoes e divergencias no nivel central da rede para coordenar resposta executiva.',
      worklistTitle: 'Fila master',
      worklistDescription: 'Pendencias de maior impacto no nucleo de governanca e controle da operacao.',
      emptyWorklistMessage: 'Sem pendencias master abertas exigindo atuacao imediata.',
      sourceTitle: 'Risco, evento e decisao',
      sourceDescription: 'Relatorio master e fontes operacionais para sustentar leitura central de risco e governanca.',
    },
  },
  {
    route: '/financeiro',
    title: 'Painel Financeiro',
    description: 'Visao de settlements, commissions e liquidez operacional da rede.',
    dataSourcePaths: ['reports/financial', 'settlements', 'commissions'],
    allowedRoles: ['PLATFORM_ADMIN'],
    layout: {
      heroTitle: 'Centro financeiro da rede',
      heroDescription: 'Monitore liquidez, repasse e comissionamento com visibilidade dos efeitos financeiros mais relevantes da operacao.',
      worklistTitle: 'Pendencias financeiras',
      worklistDescription: 'Itens que merecem atencao da franqueadora em settlements, repasses e comissoes.',
      emptyWorklistMessage: 'Nao ha pendencias financeiras acionaveis nesta visao.',
      sourceTitle: 'Liquidez, repasse e comissoes',
      sourceDescription: 'Leituras financeiras para acompanhar saude de settlement e distribuicao de comissoes na rede.',
    },
  },
  {
    route: '/telemetria',
    title: 'Telemetria dos Portais',
    description: 'Comparativo de uso, erro e gargalos operacionais entre os portais da rede.',
    dataSourcePaths: ['portal-telemetry/network', 'reports/operations', 'reports/compliance'],
    allowedRoles: ['PLATFORM_ADMIN'],
    layout: {
      heroTitle: 'Radar de uso dos portais',
      heroDescription: 'Compare adesao, erro e gargalos entre os portais da rede para orientar acompanhamento da operacao digital.',
      worklistTitle: 'Alertas da telemetria',
      worklistDescription: 'Fila dos pontos de atencao mais relevantes no uso e estabilidade dos portais da rede.',
      emptyWorklistMessage: 'Nao ha alertas telemetricos abertos para acompanhamento neste momento.',
      sourceTitle: 'Telemetria e sinais da rede',
      sourceDescription: 'Comparativo entre portais e relatarios de apoio para identificar gargalos de uso e operacao.',
    },
  },
];
