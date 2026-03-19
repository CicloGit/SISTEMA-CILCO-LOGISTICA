import type { PortalDataSource, PortalManifest, PortalUserRole } from '@ciclo-plus/ui';

export const portalAllowedRoles: PortalUserRole[] = ['PLATFORM_ADMIN', 'CUSTOMER'];

export const portalManifest: PortalManifest = {
  app: '@ciclo-plus/web-cliente',
  module: 'marketplace',
  audience: 'cliente',
  routes: ['/catalogo', '/carrinho', '/pedidos', '/acompanhamento'],
};

export const portalDataSources: PortalDataSource[] = [
  { label: 'Catalogo', path: 'catalog/products' },
  { label: 'Precos', path: 'pricing' },
  { label: 'Pedidos', path: 'orders' },
  { label: 'Relatorio operacional', path: 'reports/operations' },
];
