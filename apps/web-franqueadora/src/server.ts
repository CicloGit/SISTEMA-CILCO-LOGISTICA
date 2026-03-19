import { createPortalServer } from '@ciclo-plus/ui';
import type { PortalServerOptions } from '@ciclo-plus/ui';
import { portalAllowedRoles, portalDataSources, portalManifest, portalRouteViews } from './index';

const apiBaseUrl = process.env.API_BASE_URL ?? 'http://localhost:3000/api';
const port = Number(process.env.PORT ?? '4101');
const autoSnapshotsEnabled = process.env.AUTO_ALERT_SNAPSHOTS_ENABLED !== 'false';
const autoSnapshotsIntervalMs = Number(process.env.AUTO_ALERT_SNAPSHOTS_INTERVAL_MS ?? '3600000');
const secureCookies = process.env.PORTAL_SECURE_COOKIES === 'true';
const sessionSecret = process.env.PORTAL_SESSION_SECRET ?? `${portalManifest.app}-dev-session-secret`;

const server = createPortalServer({
  manifest: portalManifest,
  dataSources: portalDataSources,
  routeViews: portalRouteViews,
  port,
  apiBaseUrl,
  moduleGroup: 'NEXUS',
  auth: {
    allowedRoles: portalAllowedRoles,
    secureCookies,
    sessionSecret,
  },
  autoSnapshots: {
    enabled: autoSnapshotsEnabled,
    intervalMs: autoSnapshotsIntervalMs,
    createOnStartup: true,
  },
} satisfies PortalServerOptions);

server.listen(port, () => {
  console.log(`[portal] ${portalManifest.app} running on http://localhost:${port}`);
  console.log(`[portal] audience=${portalManifest.audience} moduleGroup=NEXUS`);
  console.log(`[portal] API base: ${apiBaseUrl}`);
});
