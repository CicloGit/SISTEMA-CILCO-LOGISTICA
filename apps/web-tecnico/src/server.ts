import { createPortalServer } from '@ciclo-plus/ui';
import type { PortalServerOptions } from '@ciclo-plus/ui';
import { portalAllowedRoles, portalDataSources, portalManifest, portalRouteViews } from './index';

const apiBaseUrl = process.env.API_BASE_URL ?? 'http://localhost:3000/api';
const port = Number(process.env.PORT ?? '4105');
const secureCookies = process.env.PORTAL_SECURE_COOKIES === 'true';
const sessionSecret = process.env.PORTAL_SESSION_SECRET ?? `${portalManifest.app}-dev-session-secret`;

const server = createPortalServer({
  manifest: portalManifest,
  dataSources: portalDataSources,
  routeViews: portalRouteViews,
  port,
  apiBaseUrl,
  moduleGroup: 'PROJETO_CICLO',
  auth: {
    allowedRoles: portalAllowedRoles,
    secureCookies,
    sessionSecret,
  },
} satisfies PortalServerOptions);

server.listen(port, () => {
  console.log(`[portal] ${portalManifest.app} running on http://localhost:${port}`);
  console.log(`[portal] audience=${portalManifest.audience} moduleGroup=PROJETO_CICLO`);
  console.log(`[portal] API base: ${apiBaseUrl}`);
});
