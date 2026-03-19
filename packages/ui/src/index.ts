export type UiModule = 'MPV_CICLO' | 'NEXUS' | 'PROJETO_CICLO';

export interface NavigationItem {
  module: UiModule;
  label: string;
  path: string;
}

export const uiThemeTokens = {
  colors: {
    background: '#F5F4EF',
    panel: '#FFFFFF',
    border: '#D6D2C4',
    primary: '#1E5C4A',
    accent: '#D98E04',
    text: '#1F2A30',
  },
  radius: {
    sm: '6px',
    md: '10px',
    lg: '16px',
  },
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '12px',
    lg: '20px',
  },
} as const;

const NAVIGATION: NavigationItem[] = [
  { module: 'MPV_CICLO', label: 'Dashboard', path: '/dashboard' },
  { module: 'MPV_CICLO', label: 'Pedidos', path: '/pedidos' },
  { module: 'NEXUS', label: 'Nexus Console', path: '/nexus' },
  { module: 'PROJETO_CICLO', label: 'Arquitetura', path: '/projeto-ciclo' },
];

export function navigationByModule(module: UiModule): NavigationItem[] {
  return NAVIGATION.filter((item) => item.module === module);
}

export * from './portal-server';
