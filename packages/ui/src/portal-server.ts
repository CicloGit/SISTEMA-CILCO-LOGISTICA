import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { join } from 'path';
import { createHmac, timingSafeEqual } from 'crypto';

export type PortalUserRole =
  | 'PLATFORM_ADMIN'
  | 'FRANCHISE_MANAGER'
  | 'FRANCHISE_OPERATOR'
  | 'SUPPLIER_OPERATOR'
  | 'PRODUCER_OPERATOR'
  | 'TECHNICIAN'
  | 'LOGISTICS_OPERATOR'
  | 'CUSTOMER';

export interface PortalManifest {
  app: string;
  module: string;
  audience: string;
  routes: string[];
}

export interface PortalDataSource {
  label: string;
  path: string;
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
  allowFilters?: boolean;
}

export interface PortalActionField {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'date' | 'datetime-local' | 'number' | 'select';
  required?: boolean;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  optionsSource?: {
    sourcePath: string;
    valueField?: string;
    labelField?: string;
    statusField?: string;
    allowedStatuses?: string[];
    emptyLabel?: string;
    autoFill?: Array<{ sourceField: string; targetField: string }>;
    detailsFields?: Array<{ field: string; label: string }>;
  };
}

export interface PortalRouteAction {
  id: string;
  label: string;
  path: string;
  method?: 'POST' | 'PATCH';
  description?: string;
  successMessage?: string;
  includeActorUserId?: boolean;
  actorFieldName?: string;
  priority?: 'primary' | 'secondary';
  group?: string;
  availability?: {
    sourcePath: string;
    formField?: string;
    recordIdField?: string;
    statusField?: string;
    allowedStatuses?: string[];
    hideWhenUnavailable?: boolean;
    helperText?: string;
  };
  fields: PortalActionField[];
}

export interface PortalRouteLayout {
  heroTitle?: string;
  heroDescription?: string;
  worklistTitle?: string;
  worklistDescription?: string;
  emptyWorklistMessage?: string;
  sourceTitle?: string;
  sourceDescription?: string;
}

export interface PortalRouteView {
  route: string;
  title: string;
  description: string;
  dataSourcePaths?: string[];
  allowedRoles?: PortalUserRole[];
  actions?: PortalRouteAction[];
  layout?: PortalRouteLayout;
}

export interface PortalAuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  role: PortalUserRole;
  companyId?: string | null;
  isActive: boolean;
}

export interface PortalAuthConfig {
  enabled?: boolean;
  allowedRoles?: PortalUserRole[];
  sessionCookieName?: string;
  sessionSecret?: string;
  secureCookies?: boolean;
}

export interface PortalServerOptions {
  manifest: PortalManifest;
  dataSources: PortalDataSource[];
  routeViews?: PortalRouteView[];
  port: number;
  apiBaseUrl: string;
  moduleGroup: 'MPV_CICLO' | 'NEXUS' | 'PROJETO_CICLO';
  auth?: PortalAuthConfig;
  portalUrls?: Record<string, string>;
  autoSnapshots?: {
    enabled?: boolean;
    intervalMs?: number;
    createOnStartup?: boolean;
  };
}

export interface PortalRuntimeStatus {
  startedAt: string;
  requestCount: number;
  lastRequestAt?: string;
  apiBaseUrl: string;
}

interface PortalWorklistItem {
  route: string;
  routeTitle: string;
  group: string;
  label: string;
  priority: 'primary' | 'secondary';
  eligibleCount: number;
  sourcePath?: string;
  oldestPendingAt?: string;
  oldestPendingAgeHours?: number;
}

interface PortalFilterState {
  organizationId?: string;
  franchiseId?: string;
  territoryId?: string;
  startDate?: string;
  endDate?: string;
}

interface PortalSession {
  accessToken: string;
  user: PortalAuthenticatedUser;
}

interface PortalLoginResult {
  accessToken: string;
  user: PortalAuthenticatedUser;
}

interface PortalActionTelemetryMetrics {
  successCount: number;
  errorCount: number;
  lastOutcome: string | null;
  lastUsedAt: string | null;
}

interface PortalRouteTelemetry {
  actions: Record<string, PortalActionTelemetryMetrics>;
  lastUsedAt: string | null;
}

interface PortalTelemetrySnapshot {
  routes: Record<string, PortalRouteTelemetry>;
  syncedAt: string;
  source: 'browser-sync';
}

interface PortalTelemetryStore {
  app: string;
  updatedAt: string;
  snapshots: Record<string, PortalTelemetrySnapshot>;
}

interface PortalAlertResolution {
  alertId: string;
  status: 'MONITORING' | 'RESOLVED';
  updatedAt: string;
  updatedBy?: string | null;
  comment?: string | null;
  history?: PortalAlertResolutionHistoryEntry[];
}

interface PortalAlertResolutionHistoryEntry {
  status: 'MONITORING' | 'RESOLVED';
  updatedAt: string;
  updatedBy?: string | null;
  comment?: string | null;
}

interface PortalAlertResolutionStore {
  app: string;
  updatedAt: string;
  items: Record<string, PortalAlertResolution>;
}

const DEFAULT_COOKIE_NAME = 'ciclo_portal_session';
const DEFAULT_PORTAL_URLS: Record<string, string> = {
  '@ciclo-plus/web-franqueadora': 'http://localhost:4101',
  '@ciclo-plus/web-franquia': 'http://localhost:4102',
  '@ciclo-plus/web-fornecedor': 'http://localhost:4103',
  '@ciclo-plus/web-produtor': 'http://localhost:4104',
  '@ciclo-plus/web-tecnico': 'http://localhost:4105',
  '@ciclo-plus/web-logistica': 'http://localhost:4106',
  '@ciclo-plus/web-cliente': 'http://localhost:4107',
};

let configuredPortalUrlsCache: Record<string, string> | null = null;

function createEmptyTelemetryStore(app: string): PortalTelemetryStore {
  return {
    app,
    updatedAt: new Date(0).toISOString(),
    snapshots: {},
  };
}

function telemetryDirectory(): string {
  return join(process.cwd(), '.portal-telemetry');
}

function telemetryFilePath(app: string): string {
  const safeApp = app.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'portal';
  return join(telemetryDirectory(), `${safeApp}.json`);
}

function alertResolutionFilePath(app: string): string {
  const safeApp = app.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'portal';
  return join(telemetryDirectory(), `${safeApp}.alerts.json`);
}

function exportDirectory(app: string): string {
  const safeApp = app.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'portal';
  return join(telemetryDirectory(), 'exports', safeApp);
}

function exportSnapshotFilePath(app: string, extension: 'json' | 'csv', timestamp = new Date()): string {
  const stamp = timestamp.toISOString().replace(/[:.]/g, '-');
  return join(exportDirectory(app), `alerts-${stamp}.${extension}`);
}

function loadAlertResolutionStore(app: string): PortalAlertResolutionStore {
  const filePath = alertResolutionFilePath(app);
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as PortalAlertResolutionStore;
    const items = Object.fromEntries(
      Object.entries(parsed.items && typeof parsed.items === 'object' ? parsed.items : {}).map(([alertId, value]) => {
        const raw = value as Partial<PortalAlertResolution> | undefined;
        const history = Array.isArray(raw?.history)
          ? raw.history
              .filter((entry): entry is PortalAlertResolutionHistoryEntry => Boolean(entry) && typeof entry === 'object')
              .map((entry) => ({
                status: (entry.status === 'RESOLVED' ? 'RESOLVED' : 'MONITORING') as 'MONITORING' | 'RESOLVED',
                updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date(0).toISOString(),
                updatedBy: typeof entry.updatedBy === 'string' ? entry.updatedBy : null,
                comment: typeof entry.comment === 'string' ? entry.comment : null,
              }))
          : [];
        return [
          alertId,
          {
            alertId,
            status: raw?.status === 'RESOLVED' ? 'RESOLVED' : 'MONITORING',
            updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
            updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : null,
            comment: typeof raw?.comment === 'string' ? raw.comment : null,
            history,
          } satisfies PortalAlertResolution,
        ];
      }),
    );
    return {
      app,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
      items,
    };
  } catch {
    return {
      app,
      updatedAt: new Date(0).toISOString(),
      items: {},
    };
  }
}

function persistAlertResolutionStore(store: PortalAlertResolutionStore): void {
  mkdirSync(telemetryDirectory(), { recursive: true });
  writeFileSync(alertResolutionFilePath(store.app), JSON.stringify(store, null, 2), 'utf8');
}

function persistExecutiveAlertSnapshot(app: string, jsonPayload: unknown, csvPayload: string, timestamp = new Date()): {
  jsonPath: string;
  csvPath: string;
} {
  const directory = exportDirectory(app);
  mkdirSync(directory, { recursive: true });
  const jsonPath = exportSnapshotFilePath(app, 'json', timestamp);
  const csvPath = exportSnapshotFilePath(app, 'csv', timestamp);
  writeFileSync(jsonPath, JSON.stringify(jsonPayload, null, 2), 'utf8');
  writeFileSync(csvPath, csvPayload, 'utf8');
  return { jsonPath, csvPath };
}

function normalizeTelemetryMetrics(input: unknown): PortalActionTelemetryMetrics | null {
  if (!input || typeof input !== 'object') {
    return null;
  }
  const data = input as Record<string, unknown>;
  return {
    successCount: Math.max(0, Number(data.successCount) || 0),
    errorCount: Math.max(0, Number(data.errorCount) || 0),
    lastOutcome: typeof data.lastOutcome === 'string' ? data.lastOutcome : null,
    lastUsedAt: typeof data.lastUsedAt === 'string' ? data.lastUsedAt : null,
  };
}

function normalizeTelemetrySnapshot(input: unknown): PortalTelemetrySnapshot | null {
  if (!input || typeof input !== 'object') {
    return null;
  }
  const data = input as Record<string, unknown>;
  const rawRoutes = data.routes;
  if (!rawRoutes || typeof rawRoutes !== 'object') {
    return null;
  }
  const routes: Record<string, PortalRouteTelemetry> = {};
  for (const [route, routeValue] of Object.entries(rawRoutes as Record<string, unknown>)) {
    if (!routeValue || typeof routeValue !== 'object') {
      continue;
    }
    const routeData = routeValue as Record<string, unknown>;
    const rawActions = routeData.actions;
    const actions: Record<string, PortalActionTelemetryMetrics> = {};
    if (rawActions && typeof rawActions === 'object') {
      for (const [actionId, metricsValue] of Object.entries(rawActions as Record<string, unknown>)) {
        const metrics = normalizeTelemetryMetrics(metricsValue);
        if (metrics) {
          actions[actionId] = metrics;
        }
      }
    }
    routes[route] = {
      actions,
      lastUsedAt: typeof routeData.lastUsedAt === 'string' ? routeData.lastUsedAt : null,
    };
  }
  return {
    routes,
    syncedAt: typeof data.syncedAt === 'string' ? data.syncedAt : new Date().toISOString(),
    source: 'browser-sync',
  };
}

function loadTelemetryStore(app: string): PortalTelemetryStore {
  const filePath = telemetryFilePath(app);
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as PortalTelemetryStore;
    return {
      app,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      snapshots: parsed.snapshots && typeof parsed.snapshots === 'object' ? parsed.snapshots : {},
    };
  } catch {
    return createEmptyTelemetryStore(app);
  }
}

function persistTelemetryStore(store: PortalTelemetryStore): void {
  mkdirSync(telemetryDirectory(), { recursive: true });
  writeFileSync(telemetryFilePath(store.app), JSON.stringify(store, null, 2), 'utf8');
}

function buildTelemetrySummary(store: PortalTelemetryStore): {
  updatedAt: string;
  sessions: number;
  routes: Array<{
    route: string;
    totalCount: number;
    successCount: number;
    errorCount: number;
    errorRate: number;
    lastUsedAt: string | null;
    topActions: Array<{
      actionId: string;
      totalCount: number;
      successCount: number;
      errorCount: number;
      errorRate: number;
      lastUsedAt: string | null;
    }>;
  }>;
} {
  const aggregateByRoute = new Map<
    string,
    {
      successCount: number;
      errorCount: number;
      lastUsedAt: string | null;
      actions: Map<string, { successCount: number; errorCount: number; lastUsedAt: string | null }>;
    }
  >();

  for (const snapshot of Object.values(store.snapshots)) {
    for (const [route, routeTelemetry] of Object.entries(snapshot.routes)) {
      if (!aggregateByRoute.has(route)) {
        aggregateByRoute.set(route, {
          successCount: 0,
          errorCount: 0,
          lastUsedAt: null,
          actions: new Map(),
        });
      }
      const routeAggregate = aggregateByRoute.get(route)!;
      if (routeTelemetry.lastUsedAt && (!routeAggregate.lastUsedAt || routeTelemetry.lastUsedAt > routeAggregate.lastUsedAt)) {
        routeAggregate.lastUsedAt = routeTelemetry.lastUsedAt;
      }
      for (const [actionId, metrics] of Object.entries(routeTelemetry.actions)) {
        routeAggregate.successCount += metrics.successCount;
        routeAggregate.errorCount += metrics.errorCount;
        const currentAction = routeAggregate.actions.get(actionId) ?? {
          successCount: 0,
          errorCount: 0,
          lastUsedAt: null,
        };
        currentAction.successCount += metrics.successCount;
        currentAction.errorCount += metrics.errorCount;
        if (metrics.lastUsedAt && (!currentAction.lastUsedAt || metrics.lastUsedAt > currentAction.lastUsedAt)) {
          currentAction.lastUsedAt = metrics.lastUsedAt;
        }
        routeAggregate.actions.set(actionId, currentAction);
      }
    }
  }

  return {
    updatedAt: store.updatedAt,
    sessions: Object.keys(store.snapshots).length,
    routes: Array.from(aggregateByRoute.entries())
      .map(([route, aggregate]) => {
        const totalCount = aggregate.successCount + aggregate.errorCount;
        return {
          route,
          totalCount,
          successCount: aggregate.successCount,
          errorCount: aggregate.errorCount,
          errorRate: totalCount > 0 ? aggregate.errorCount / totalCount : 0,
          lastUsedAt: aggregate.lastUsedAt,
          topActions: Array.from(aggregate.actions.entries())
            .map(([actionId, action]) => {
              const actionTotal = action.successCount + action.errorCount;
              return {
                actionId,
                totalCount: actionTotal,
                successCount: action.successCount,
                errorCount: action.errorCount,
                errorRate: actionTotal > 0 ? action.errorCount / actionTotal : 0,
                lastUsedAt: action.lastUsedAt,
              };
            })
            .sort((left, right) => right.totalCount - left.totalCount || right.errorRate - left.errorRate)
            .slice(0, 5),
        };
      })
      .sort((left, right) => right.totalCount - left.totalCount || right.errorRate - left.errorRate),
  };
}

function loadNetworkTelemetrySummary(currentApp: string): Array<{
  app: string;
  updatedAt: string;
  sessions: number;
  totalCount: number;
  errorCount: number;
  errorRate: number;
  busiestRoute?: string;
  busiestRouteCount?: number;
  hotspotAction?: string;
  portalUrl?: string;
  busiestRouteUrl?: string;
}> {
  if (!existsSync(telemetryDirectory())) {
    return [];
  }

  return readdirSync(telemetryDirectory())
    .filter((entry) => entry.endsWith('.json'))
    .map((entry) => {
      const filePath = join(telemetryDirectory(), entry);
      try {
        const raw = JSON.parse(readFileSync(filePath, 'utf8')) as PortalTelemetryStore;
        const summary = buildTelemetrySummary({
          app: raw.app ?? entry.replace(/\.json$/i, ''),
          updatedAt: raw.updatedAt ?? new Date(0).toISOString(),
          snapshots: raw.snapshots ?? {},
        });
        const totalCount = summary.routes.reduce((acc, route) => acc + route.totalCount, 0);
        const errorCount = summary.routes.reduce((acc, route) => acc + route.errorCount, 0);
        const busiestRoute = summary.routes[0];
        const hotspotAction = summary.routes
          .flatMap((route) => route.topActions.map((action) => ({ route: route.route, ...action })))
          .sort((left, right) => right.errorRate - left.errorRate || right.totalCount - left.totalCount)[0];
        return {
          app: raw.app ?? entry.replace(/\.json$/i, ''),
          updatedAt: summary.updatedAt,
          sessions: summary.sessions,
          totalCount,
          errorCount,
          errorRate: totalCount > 0 ? errorCount / totalCount : 0,
          busiestRoute: busiestRoute?.route,
          busiestRouteCount: busiestRoute?.totalCount,
          hotspotAction: hotspotAction ? `${hotspotAction.route} :: ${hotspotAction.actionId}` : undefined,
          portalUrl: configuredPortalUrls()[raw.app ?? entry.replace(/\.json$/i, '')],
          busiestRouteUrl:
            configuredPortalUrls()[raw.app ?? entry.replace(/\.json$/i, '')] && busiestRoute?.route
              ? `${configuredPortalUrls()[raw.app ?? entry.replace(/\.json$/i, '')]}${busiestRoute.route}`
              : undefined,
        };
      } catch {
        return {
          app: entry.replace(/\.json$/i, ''),
          updatedAt: new Date(0).toISOString(),
          sessions: 0,
          totalCount: 0,
          errorCount: 0,
          errorRate: 0,
          busiestRoute: undefined,
          busiestRouteCount: undefined,
          hotspotAction: undefined,
          portalUrl: configuredPortalUrls()[entry.replace(/\.json$/i, '')],
          busiestRouteUrl: undefined,
        };
      }
    })
    .sort((left, right) => {
      const currentBoostLeft = left.app === currentApp ? 1 : 0;
      const currentBoostRight = right.app === currentApp ? 1 : 0;
      return currentBoostRight - currentBoostLeft || right.totalCount - left.totalCount || right.errorRate - left.errorRate;
    });
}

function buildTelemetryExecutiveAlerts(
  records: Array<Record<string, unknown>>,
  resolutions: Record<string, PortalAlertResolution>,
): Array<{
  id: string;
  level: 'critical' | 'attention' | 'normal';
  title: string;
  description: string;
  portalUrl?: string;
  routeUrl?: string;
  resolution?: PortalAlertResolution;
}> {
  const alerts: Array<{
    id: string;
    level: 'critical' | 'attention' | 'normal';
    title: string;
    description: string;
    portalUrl?: string;
    routeUrl?: string;
    resolution?: PortalAlertResolution;
  }> = [];
  const sortedByErrorRate = [...records].sort((left, right) => Number(right?.errorRate || 0) - Number(left?.errorRate || 0));
  const sortedByUsage = [...records].sort((left, right) => Number(right?.totalCount || 0) - Number(left?.totalCount || 0));
  const criticalErrorPortal = sortedByErrorRate.find((record) => Number(record?.totalCount || 0) >= 3 && Number(record?.errorRate || 0) >= 0.35);
  const attentionErrorPortal = !criticalErrorPortal
    ? sortedByErrorRate.find((record) => Number(record?.totalCount || 0) >= 2 && Number(record?.errorRate || 0) >= 0.2)
    : null;
  const lowUsagePortal = [...records]
    .filter((record) => Number(record?.sessions || 0) > 0)
    .sort((left, right) => Number(left?.totalCount || 0) - Number(right?.totalCount || 0))[0];
  const busiestPortal = sortedByUsage[0];

  if (criticalErrorPortal) {
    alerts.push({
      id: 'critical-error:' + String(criticalErrorPortal.app || 'portal'),
      level: 'critical',
      title: 'Erro elevado em ' + String(criticalErrorPortal.app || 'portal'),
      description:
        'Taxa de erro de ' +
        Math.round(Number(criticalErrorPortal.errorRate || 0) * 100) +
        '% com ' +
        Number(criticalErrorPortal.totalCount || 0) +
        ' uso(s). Hotspot: ' +
        String(criticalErrorPortal.hotspotAction || 'n/d') +
        '.',
      portalUrl: typeof criticalErrorPortal.portalUrl === 'string' ? criticalErrorPortal.portalUrl : undefined,
      routeUrl: typeof criticalErrorPortal.busiestRouteUrl === 'string' ? criticalErrorPortal.busiestRouteUrl : undefined,
      resolution: resolutions['critical-error:' + String(criticalErrorPortal.app || 'portal')],
    });
  } else if (attentionErrorPortal) {
    alerts.push({
      id: 'attention-error:' + String(attentionErrorPortal.app || 'portal'),
      level: 'attention',
      title: 'Erro em observacao em ' + String(attentionErrorPortal.app || 'portal'),
      description:
        'Taxa de erro de ' +
        Math.round(Number(attentionErrorPortal.errorRate || 0) * 100) +
        '% com ' +
        Number(attentionErrorPortal.totalCount || 0) +
        ' uso(s).',
      portalUrl: typeof attentionErrorPortal.portalUrl === 'string' ? attentionErrorPortal.portalUrl : undefined,
      routeUrl: typeof attentionErrorPortal.busiestRouteUrl === 'string' ? attentionErrorPortal.busiestRouteUrl : undefined,
      resolution: resolutions['attention-error:' + String(attentionErrorPortal.app || 'portal')],
    });
  }

  if (lowUsagePortal) {
    const alertId = 'low-usage:' + String(lowUsagePortal.app || 'portal');
    alerts.push({
      id: alertId,
      level: Number(lowUsagePortal.totalCount || 0) === 0 ? 'attention' : 'normal',
      title: 'Baixo uso em ' + String(lowUsagePortal.app || 'portal'),
      description:
        'Volume atual de ' +
        Number(lowUsagePortal.totalCount || 0) +
        ' uso(s) com ' +
        Number(lowUsagePortal.sessions || 0) +
        ' sessao(oes) sincronizada(s).',
      portalUrl: typeof lowUsagePortal.portalUrl === 'string' ? lowUsagePortal.portalUrl : undefined,
      routeUrl: typeof lowUsagePortal.busiestRouteUrl === 'string' ? lowUsagePortal.busiestRouteUrl : undefined,
      resolution: resolutions[alertId],
    });
  }

  if (busiestPortal) {
    const alertId = 'busiest:' + String(busiestPortal.app || 'portal');
    alerts.push({
      id: alertId,
      level: 'normal',
      title: 'Maior carga operacional em ' + String(busiestPortal.app || 'portal'),
      description:
        'Rota mais ativa: ' +
        String(busiestPortal.busiestRoute || 'n/d') +
        ' com ' +
        Number(busiestPortal.busiestRouteCount || 0) +
        ' uso(s).',
      portalUrl: typeof busiestPortal.portalUrl === 'string' ? busiestPortal.portalUrl : undefined,
      routeUrl: typeof busiestPortal.busiestRouteUrl === 'string' ? busiestPortal.busiestRouteUrl : undefined,
      resolution: resolutions[alertId],
    });
  }

  return alerts;
}

function escapeCsv(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n;]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildExecutiveAlertsExport(
  app: string,
  resolutions: Record<string, PortalAlertResolution>,
): Array<{
  alertId: string;
  level: string;
  title: string;
  description: string;
  status: string;
  updatedAt: string;
  updatedBy: string;
  comment: string;
  portalUrl: string;
  routeUrl: string;
}> {
  const records = loadNetworkTelemetrySummary(app);
  return buildTelemetryExecutiveAlerts(records, resolutions).map((alert) => ({
    alertId: alert.id,
    level: alert.level,
    title: alert.title,
    description: alert.description,
    status: alert.resolution?.status ?? 'OPEN',
    updatedAt: alert.resolution?.updatedAt ?? '',
    updatedBy: alert.resolution?.updatedBy ?? '',
    comment: alert.resolution?.comment ?? '',
    portalUrl: alert.portalUrl ?? '',
    routeUrl: alert.routeUrl ?? '',
  }));
}

function extractPortalNameFromAlert(alert: { title: string }): string {
  const match = alert.title.match(/em\s+(.+)$/i);
  return match?.[1]?.trim() || 'desconhecido';
}

function buildExecutiveAlertsSummary(
  alerts: Array<{
    alertId: string;
    level: string;
    title: string;
    description: string;
    status: string;
    updatedAt: string;
    updatedBy: string;
    comment: string;
    portalUrl: string;
    routeUrl: string;
  }>,
): {
  total: number;
  byStatus: Record<string, number>;
  byLevel: Record<string, number>;
  byPortal: Array<{ portal: string; count: number }>;
} {
  const byStatus: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const portalMap = new Map<string, number>();

  for (const alert of alerts) {
    byStatus[alert.status] = (byStatus[alert.status] ?? 0) + 1;
    byLevel[alert.level] = (byLevel[alert.level] ?? 0) + 1;
    const portal = extractPortalNameFromAlert(alert);
    portalMap.set(portal, (portalMap.get(portal) ?? 0) + 1);
  }

  return {
    total: alerts.length,
    byStatus,
    byLevel,
    byPortal: Array.from(portalMap.entries())
      .map(([portal, count]) => ({ portal, count }))
      .sort((left, right) => right.count - left.count || left.portal.localeCompare(right.portal)),
  };
}

function buildExecutiveAlertsCsv(
  alerts: Array<{
    alertId: string;
    level: string;
    title: string;
    description: string;
    status: string;
    updatedAt: string;
    updatedBy: string;
    comment: string;
    portalUrl: string;
    routeUrl: string;
  }>,
  summary: {
    total: number;
    byStatus: Record<string, number>;
    byLevel: Record<string, number>;
    byPortal: Array<{ portal: string; count: number }>;
  },
): string {
  const header = ['alertId', 'level', 'title', 'description', 'status', 'updatedAt', 'updatedBy', 'comment', 'portalUrl', 'routeUrl'];
  return [
    ['metric', 'value'].join(','),
    ['total', escapeCsv(summary.total)].join(','),
    ...Object.entries(summary.byStatus).map(([status, count]) => [escapeCsv('status:' + status), escapeCsv(count)].join(',')),
    ...Object.entries(summary.byLevel).map(([level, count]) => [escapeCsv('level:' + level), escapeCsv(count)].join(',')),
    ...summary.byPortal.map((item) => [escapeCsv('portal:' + item.portal), escapeCsv(item.count)].join(',')),
    '',
    header.join(','),
    ...alerts.map((alert) =>
      [
        alert.alertId,
        alert.level,
        alert.title,
        alert.description,
        alert.status,
        alert.updatedAt,
        alert.updatedBy,
        alert.comment,
        alert.portalUrl,
        alert.routeUrl,
      ]
        .map((value) => escapeCsv(value))
        .join(','),
    ),
  ].join('\n');
}

function buildExecutiveAlertsExportBundle(app: string, resolutions: Record<string, PortalAlertResolution>, timestamp = new Date()): {
  timestamp: string;
  alerts: Array<{
    alertId: string;
    level: string;
    title: string;
    description: string;
    status: string;
    updatedAt: string;
    updatedBy: string;
    comment: string;
    portalUrl: string;
    routeUrl: string;
  }>;
  summary: {
    total: number;
    byStatus: Record<string, number>;
    byLevel: Record<string, number>;
    byPortal: Array<{ portal: string; count: number }>;
  };
  jsonPayload: {
    app: string;
    generatedAt: string;
    summary: {
      total: number;
      byStatus: Record<string, number>;
      byLevel: Record<string, number>;
      byPortal: Array<{ portal: string; count: number }>;
    };
    alerts: Array<{
      alertId: string;
      level: string;
      title: string;
      description: string;
      status: string;
      updatedAt: string;
      updatedBy: string;
      comment: string;
      portalUrl: string;
      routeUrl: string;
    }>;
  };
  csvPayload: string;
} {
  const alerts = buildExecutiveAlertsExport(app, resolutions);
  const summary = buildExecutiveAlertsSummary(alerts);
  const generatedAt = timestamp.toISOString();
  const jsonPayload = {
    app,
    generatedAt,
    summary,
    alerts,
  };
  return {
    timestamp: generatedAt,
    alerts,
    summary,
    jsonPayload,
    csvPayload: buildExecutiveAlertsCsv(alerts, summary),
  };
}

function createExecutiveAlertSnapshot(app: string, resolutions: Record<string, PortalAlertResolution>, timestamp = new Date()): {
  generatedAt: string;
  summary: {
    total: number;
    byStatus: Record<string, number>;
    byLevel: Record<string, number>;
    byPortal: Array<{ portal: string; count: number }>;
  };
  files: {
    jsonPath: string;
    csvPath: string;
  };
} {
  const bundle = buildExecutiveAlertsExportBundle(app, resolutions, timestamp);
  const files = persistExecutiveAlertSnapshot(app, bundle.jsonPayload, bundle.csvPayload, timestamp);
  return {
    generatedAt: bundle.timestamp,
    summary: bundle.summary,
    files,
  };
}

function normalizeApiBaseUrl(apiBaseUrl: string): string {
  return apiBaseUrl.endsWith('/') ? apiBaseUrl.slice(0, -1) : apiBaseUrl;
}

function configuredPortalUrls(options?: PortalServerOptions): Record<string, string> {
  if (configuredPortalUrlsCache) {
    return {
      ...configuredPortalUrlsCache,
      ...(options?.portalUrls ?? {}),
    };
  }

  let fromJson: Record<string, string> = {};
  const rawJson = process.env.PORTAL_PUBLIC_URLS_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      fromJson = Object.fromEntries(
        Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && Boolean(entry[1])),
      );
    } catch {
      fromJson = {};
    }
  }

  configuredPortalUrlsCache = {
    ...DEFAULT_PORTAL_URLS,
    ...fromJson,
  };

  return {
    ...configuredPortalUrlsCache,
    ...(options?.portalUrls ?? {}),
  };
}

function authEnabled(options: PortalServerOptions): boolean {
  return options.auth?.enabled !== false;
}

function cookieName(options: PortalServerOptions): string {
  return options.auth?.sessionCookieName ?? DEFAULT_COOKIE_NAME;
}

function sessionSecret(options: PortalServerOptions): string {
  return options.auth?.sessionSecret ?? 'local-dev-portal-session-secret';
}

function sendJson(response: ServerResponse, status: number, payload: unknown): void {
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(payload));
}

function sendHtml(response: ServerResponse, html: string, status = 200): void {
  response.statusCode = status;
  response.setHeader('content-type', 'text/html; charset=utf-8');
  response.end(html);
}

function redirect(response: ServerResponse, location: string): void {
  response.statusCode = 302;
  response.setHeader('location', location);
  response.end();
}

function parsePath(request: IncomingMessage): string {
  return new URL(request.url ?? '/', 'http://localhost').pathname;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePreview(data: unknown): unknown {
  if (Array.isArray(data)) {
    return { size: data.length, sample: data.slice(0, 3) };
  }
  if (data && typeof data === 'object') {
    return data;
  }
  return { value: data ?? null };
}

function normalizeRecords(data: unknown): Array<Record<string, unknown>> | undefined {
  if (Array.isArray(data)) {
    return data
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 50);
  }
  return undefined;
}

function getByPath(input: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (!current || typeof current !== 'object') {
      return undefined;
    }
    return (current as Record<string, unknown>)[key];
  }, input);
}

function matchesAllowedStatuses(
  record: Record<string, unknown>,
  statusField: string,
  allowedStatuses?: string[],
): boolean {
  if (!allowedStatuses?.length) {
    return true;
  }
  return allowedStatuses.includes(String(getByPath(record, statusField) ?? ''));
}

function collectActionSourceRecords(
  action: PortalRouteAction,
  sourceRecords: Map<string, Array<Record<string, unknown>>>,
): { sourcePath?: string; eligibleCount: number; oldestPendingAt?: string; oldestPendingAgeHours?: number } {
  const timestampFields = ['requestedAt', 'scheduledAt', 'createdAt', 'detectedAt', 'plannedAt', 'startedAt', 'occurredAt', 'updatedAt'];
  const summarize = (records: Array<Record<string, unknown>>, sourcePath?: string, statusField = 'status', allowedStatuses?: string[]) => {
    const eligibleRecords = records.filter((record) => matchesAllowedStatuses(record, statusField, allowedStatuses));
    const timestamps = eligibleRecords
      .map((record) =>
        timestampFields
          .map((field) => getByPath(record, field))
          .find((value) => typeof value === 'string' && !Number.isNaN(Date.parse(value)))
      )
      .filter((value): value is string => typeof value === 'string');
    const oldestPendingAt = timestamps.sort((left, right) => Date.parse(left) - Date.parse(right))[0];
    const oldestPendingAgeHours = oldestPendingAt
      ? Math.max(0, Math.round((Date.now() - Date.parse(oldestPendingAt)) / 36e5))
      : undefined;
    return {
      sourcePath,
      eligibleCount: eligibleRecords.length,
      oldestPendingAt,
      oldestPendingAgeHours,
    };
  };

  if (action.availability?.sourcePath) {
    const records = sourceRecords.get(action.availability.sourcePath) ?? [];
    const statusField = action.availability.statusField ?? 'status';
    return summarize(records, action.availability.sourcePath, statusField, action.availability?.allowedStatuses);
  }

  const fieldWithSource = action.fields.find((field) => field.optionsSource?.sourcePath);
  if (fieldWithSource?.optionsSource) {
    const records = sourceRecords.get(fieldWithSource.optionsSource.sourcePath) ?? [];
    const statusField = fieldWithSource.optionsSource.statusField ?? 'status';
    return summarize(
      records,
      fieldWithSource.optionsSource.sourcePath,
      statusField,
      fieldWithSource.optionsSource?.allowedStatuses,
    );
  }

  return {
    sourcePath: undefined,
    eligibleCount: 1,
    oldestPendingAt: undefined,
    oldestPendingAgeHours: undefined,
  };
}

function toTitle(value: string): string {
  return value
    .split(/[-_]/g)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function parseCookies(request: IncomingMessage): Record<string, string> {
  const header = request.headers.cookie;
  if (!header) {
    return {};
  }

  return header.split(';').reduce<Record<string, string>>((accumulator, part) => {
    const separator = part.indexOf('=');
    if (separator < 0) {
      return accumulator;
    }
    accumulator[part.slice(0, separator).trim()] = decodeURIComponent(part.slice(separator + 1).trim());
    return accumulator;
  }, {});
}

function signSessionPayload(payload: string, options: PortalServerOptions): string {
  return createHmac('sha256', sessionSecret(options)).update(payload).digest('base64url');
}

function serializeSession(session: PortalSession, options: PortalServerOptions): string {
  const payload = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const signature = signSessionPayload(payload, options);
  return `${payload}.${signature}`;
}

function deserializeSession(value: string | undefined, options: PortalServerOptions): PortalSession | null {
  if (!value) {
    return null;
  }

  try {
    const separatorIndex = value.lastIndexOf('.');
    if (separatorIndex <= 0) {
      return null;
    }
    const payload = value.slice(0, separatorIndex);
    const signature = value.slice(separatorIndex + 1);
    const expectedSignature = signSessionPayload(payload, options);
    const isValidSignature =
      signature.length === expectedSignature.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
    if (!isValidSignature) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as PortalSession;
    if (!parsed?.accessToken || !parsed?.user?.role) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getSession(request: IncomingMessage, options: PortalServerOptions): PortalSession | null {
  return deserializeSession(parseCookies(request)[cookieName(options)], options);
}

function buildSessionCookie(session: PortalSession, options: PortalServerOptions): string {
  const secureFlag = options.auth?.secureCookies ? '; Secure' : '';
  return `${cookieName(options)}=${encodeURIComponent(serializeSession(session, options))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200${secureFlag}`;
}

function buildClearSessionCookie(options: PortalServerOptions): string {
  const secureFlag = options.auth?.secureCookies ? '; Secure' : '';
  return `${cookieName(options)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag}`;
}

function withAuth(headers: Record<string, string>, session: PortalSession | null): Record<string, string> {
  if (!session?.accessToken) {
    return headers;
  }

  return {
    ...headers,
    authorization: `Bearer ${session.accessToken}`,
  };
}

function requiredRolesForPath(options: PortalServerOptions, path: string): PortalUserRole[] {
  const routeRoles = options.routeViews?.find((view) => view.route === path)?.allowedRoles;
  return routeRoles ?? options.auth?.allowedRoles ?? [];
}

function isAllowed(options: PortalServerOptions, session: PortalSession | null, path: string): boolean {
  if (!session) {
    return false;
  }

  const requiredRoles = requiredRolesForPath(options, path);
  return !requiredRoles.length || requiredRoles.includes(session.user.role);
}

function renderLoginHtml(options: PortalServerOptions, nextPath: string, errorMessage?: string): string {
  const error = errorMessage
    ? `<p style="margin:0 0 16px 0;padding:10px 12px;border:1px solid #f5c0aa;border-radius:10px;background:#fff2ec;color:#9a3412;">${escapeHtml(errorMessage)}</p>`
    : '';
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${options.manifest.app} | Login</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at top,#efe8d6 0%,#f5f4ef 45%,#e8ece8 100%);color:#1f2a30;font-family:'Segoe UI',Tahoma,Verdana,sans-serif}
    .panel{width:min(440px,100%);background:#fff;border:1px solid #d6d2c4;border-radius:18px;padding:28px;box-shadow:0 18px 40px rgba(31,42,48,.08)}
    h1{margin:0 0 8px 0;color:#1e5c4a} p{color:#55636b;line-height:1.5} form{display:grid;gap:14px}
    label{display:grid;gap:6px;font-size:13px;color:#4a575f} input{border:1px solid #d6d2c4;border-radius:10px;padding:11px 12px;font:inherit}
    button{border:1px solid #1e5c4a;background:#1e5c4a;color:#fff;border-radius:10px;padding:11px 14px;cursor:pointer;font:inherit;font-weight:700}
  </style>
</head>
<body>
  <main class="panel">
    <h1>Acesso ao Portal</h1>
    <p>${options.manifest.app} | Publico ${options.manifest.audience} | Modulo ${options.moduleGroup}</p>
    ${error}
    <form method="post" action="/login">
      <input type="hidden" name="next" value="${escapeHtml(nextPath)}" />
      <label>E-mail<input name="email" type="email" autocomplete="username" required /></label>
      <label>Senha<input name="password" type="password" autocomplete="current-password" required /></label>
      <button type="submit">Entrar</button>
    </form>
  </main>
</body>
</html>`;
}

function renderForbiddenHtml(options: PortalServerOptions, session: PortalSession, path: string): string {
  const required = requiredRolesForPath(options, path);
  const requiredLabel = required.length ? required.join(', ') : 'qualquer usuario autenticado';
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${options.manifest.app} | Acesso negado</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f5f4ef;color:#1f2a30;font-family:'Segoe UI',Tahoma,Verdana,sans-serif}
    .panel{max-width:520px;background:#fff;border:1px solid #d6d2c4;border-radius:18px;padding:28px;box-shadow:0 18px 40px rgba(31,42,48,.08)}
    h1{margin-top:0;color:#9a3412} a{color:#1e5c4a}
  </style>
</head>
<body>
  <main class="panel">
    <h1>Acesso negado</h1>
    <p>O usuario <strong>${escapeHtml(session.user.fullName)}</strong> possui o papel <strong>${escapeHtml(session.user.role)}</strong>, mas a rota <strong>${escapeHtml(path)}</strong> exige <strong>${escapeHtml(requiredLabel)}</strong>.</p>
    <p><a href="/logout">Sair e trocar de usuario</a></p>
  </main>
</body>
</html>`;
}

function renderHomeHtml(
  options: PortalServerOptions,
  status: PortalRuntimeStatus,
  activePath: string,
  filters: PortalFilterState,
  session: PortalSession | null,
): string {
  const activeView = options.routeViews?.find((view) => view.route === activePath);
  const pageTitle = activeView?.title ?? options.manifest.app;
  const pageDescription = activeView?.description ?? `Modulo ${options.moduleGroup} | Publico ${options.manifest.audience}`;
  const activeActions = activeView?.actions ?? [];
  const activeLayout = activeView?.layout ?? {};
  const navLinks = options.manifest.routes
    .map((route) => `<li><a href="${route}"${route === activePath ? ' style="color:#1e5c4a;font-weight:700;"' : ''}>${toTitle(route.replace(/^\//, ''))}</a></li>`)
    .join('');
  const userBadge = session
    ? `<span class="badge">Usuario: ${escapeHtml(session.user.fullName)} | ${escapeHtml(session.user.role)}</span><a class="badge" href="/logout">Sair</a>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${options.manifest.app}</title>
  <style>
    :root{--panel:#fff;--panel-soft:#fcfbf7;--border:#d6d2c4;--text:#1f2a30;--text-soft:#5d6b73;--brand:#1e5c4a;--brand-strong:#17483a;--accent:#d98e04;--shadow:0 14px 32px rgba(31,42,48,.07)}
    *{box-sizing:border-box} html{scroll-behavior:smooth} body{margin:0;font-family:'Segoe UI',Tahoma,Verdana,sans-serif;background:
      radial-gradient(circle at top left, rgba(217,142,4,.12), transparent 30%),
      linear-gradient(135deg,#f5f4ef 0%,#ece8dd 100%);color:var(--text)}
    a{color:inherit}
    .container{max-width:1320px;margin:0 auto;padding:28px 24px 40px}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;gap:16px;flex-wrap:wrap}
    .badge{border:1px solid var(--border);background:rgba(255,255,255,.86);backdrop-filter:blur(6px);padding:8px 12px;border-radius:999px;font-size:12px;color:var(--text);text-decoration:none}
    .layout{display:grid;grid-template-columns:300px minmax(0,1fr);gap:20px}.card{background:rgba(255,255,255,.94);border:1px solid rgba(214,210,196,.9);border-radius:18px;padding:18px;box-shadow:var(--shadow)}
    .layout > .card:first-child{position:sticky;top:20px;align-self:start}
    .overview{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(260px,1fr);gap:14px;margin-bottom:16px}
    .overview-hero{background:linear-gradient(140deg,#1e5c4a 0%,#2a7560 60%,#d98e04 140%);color:#fff;border:none}
    .overview-hero h2{margin:0 0 10px 0;color:#fff;font-size:24px}
    .overview-hero p{margin:0 0 14px 0;color:rgba(255,255,255,.85);line-height:1.5}
    .overview-meta{display:flex;gap:8px;flex-wrap:wrap}
    .overview-meta .badge{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.2);color:#fff}
    .overview-side{display:grid;gap:12px}
    .signal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
    .signal-card{border:1px solid var(--border);border-radius:12px;padding:12px;background:#fff}
    .signal-card .label{font-size:12px;color:#5d6b73}
    .signal-card .value{font-size:22px;font-weight:700;color:var(--brand);margin-top:6px}
    .signal-card .hint{margin-top:6px;font-size:11px;color:#6a777f}
    .insight-rail{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:16px}
    .insight-card{border:1px solid var(--border);border-radius:12px;padding:12px;background:linear-gradient(180deg,#fff 0%,#faf8f2 100%)}
    .insight-card h3{margin:0 0 6px 0;font-size:14px;color:var(--brand)}
    .insight-card p{margin:0;font-size:12px;color:#5d6b73;line-height:1.45}
    .insight-card.critical{border-color:#f5c0aa;background:linear-gradient(180deg,#fff8f6 0%,#fff1ec 100%)}
    .insight-card.attention{border-color:#ecd9a4;background:linear-gradient(180deg,#fffdf3 0%,#fff8e8 100%)}
    .card h2{margin-top:0;font-size:16px;color:var(--brand)} .nav{padding-left:0;margin:0;display:grid;gap:8px;list-style:none} .nav a{display:block;padding:10px 12px;border-radius:12px;color:var(--text);text-decoration:none;background:transparent;transition:background .18s ease,color .18s ease,transform .18s ease}
    .nav a:hover{color:var(--brand);background:#f4f8f6;transform:translateX(2px)} .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:16px}
    .stat,.source-card{border:1px solid var(--border);border-radius:14px;padding:14px;background:#fff} .stat .name{font-size:12px;color:#4a575f;text-transform:uppercase;letter-spacing:.04em} .stat .value{font-size:24px;font-weight:700;color:var(--brand);margin-top:6px}
    .source-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-top:16px} .source-card h3,.action-card h3{margin:0 0 8px 0;font-size:14px;color:var(--brand)}
    .source-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:#5d6b73;margin-bottom:8px}
    .source-record-grid{display:grid;gap:8px;margin:0 0 12px 0}
    .source-record-card{border:1px solid var(--border);border-radius:12px;padding:10px 12px;background:#faf9f5;cursor:pointer;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}
    .source-record-card:hover{transform:translateY(-1px);box-shadow:0 8px 18px rgba(31,42,48,.06);border-color:#c6c0ad}
    .source-record-card strong{display:block;color:var(--text);margin-bottom:4px}
    .source-record-card p{margin:0;font-size:12px;color:#5d6b73;line-height:1.45}
    .source-record-card.domain{padding:12px;background:linear-gradient(180deg,#fff 0%,#faf8f2 100%)}
    .source-record-card.recent-action{border-color:#d98e04;box-shadow:0 0 0 2px rgba(217,142,4,.18);background:linear-gradient(180deg,#fff8eb 0%,#fffaf1 100%)}
    .record-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px}
    .record-head strong{margin:0}
    .record-badges{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
    .record-kpis{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 8px 0}
    .record-kpis .chip{background:#fff}
    .record-lines{display:grid;gap:4px}
    .record-lines div{font-size:12px;color:#52616a;line-height:1.4}
    .record-lines strong{display:inline;color:#324048;margin:0}
    .recent-action-badge{margin-top:8px}
    .chip{display:inline-flex;align-items:center;border-radius:999px;padding:3px 8px;font-size:11px;border:1px solid var(--border);background:#f7f5ef}
    .chip.ok{color:#1e5c4a;border-color:#9bc2b3;background:#eef8f3}.chip.error{color:#9a3412;border-color:#f5c0aa;background:#fff2ec}
    .chip.warn{color:#7c5a10;border-color:#ecd9a4;background:#fff8e1}
    .source-card pre,pre{margin:0;white-space:pre-wrap;word-break:break-word;border:1px solid var(--border);border-radius:10px;padding:12px;background:#faf9f5}
    .source-card pre{max-height:220px;font-size:12px} pre{max-height:340px;overflow:auto}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;position:sticky;top:0;z-index:2;padding-bottom:4px;background:linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,0))}
    .alert-list{display:grid;gap:10px;margin:0 0 12px 0}.alert-card{border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:#faf9f5}
    .alert-card.critical{border-color:#f5c0aa;background:#fff2ec}.alert-card.attention{border-color:#ecd9a4;background:#fff8e1}.alert-card.normal{border-color:#9bc2b3;background:#eef8f3}
    .alert-card strong{display:block;color:var(--text);margin-bottom:4px}.alert-card p{margin:0;font-size:12px;color:#5d6b73}
    .alert-links{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.alert-links a{display:inline-flex;align-items:center;border:1px solid var(--brand);border-radius:999px;padding:6px 10px;font-size:11px;color:var(--brand);text-decoration:none;background:#fff}
    .alert-status{margin-top:8px;font-size:11px;color:#44525a}
    .alert-history{margin-top:8px;padding:8px 10px;border:1px dashed var(--border);border-radius:8px;background:#fff;font-size:11px;color:#44525a}
    .alert-history div + div{margin-top:6px}
    .alert-comment{width:100%;margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:8px 10px;font:inherit;font-size:12px;color:var(--text);background:#fff}
    .alert-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px 0}.alert-toolbar button.active{background:#1e5c4a;color:#fff}
    .filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:16px;padding:12px;border:1px solid var(--border);border-radius:14px;background:var(--panel-soft)}.filters label{display:grid;gap:6px;font-size:12px;color:#4a575f}
    .filters input{border:1px solid var(--border);border-radius:10px;padding:9px 10px;font:inherit;background:#fff;color:var(--text)}
    .action-sections{display:grid;gap:16px;margin:16px 0}.action-section{border:1px solid var(--border);border-radius:12px;padding:14px;background:#fcfbf7}
    .action-section h3{margin:0 0 6px 0;font-size:15px;color:var(--brand)}.action-section p{margin:0 0 12px 0;font-size:12px;color:#5d6b73}
    .section-header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.section-header button{padding:6px 10px;font-size:11px}
    .action-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}.action-card{border:1px solid var(--border);border-radius:14px;padding:14px;background:#fff}
    .action-card.disabled{opacity:.6;background:#faf9f5}.action-card.hidden{display:none}
    .action-card.primary{border-color:#9bc2b3;box-shadow:0 0 0 1px rgba(30,92,74,.08)} .action-card.secondary{border-style:dashed}
    .action-card.autofocus{box-shadow:0 0 0 2px rgba(217,142,4,.28);border-color:#d98e04}
    .action-card.error-hotspot{box-shadow:0 0 0 2px rgba(154,52,18,.18);border-color:#f5c0aa}
    .action-card form{display:grid;gap:10px}.action-card label{display:grid;gap:6px;font-size:12px;color:#4a575f}.action-card input,.action-card textarea,.action-card select{border:1px solid var(--border);border-radius:10px;padding:9px 10px;font:inherit;background:#fff;color:var(--text)}
    .action-card textarea{min-height:84px;resize:vertical}.action-result{margin-top:8px;font-size:12px;color:#4a575f}.action-helper{margin:0 0 10px 0;font-size:12px;color:#5d6b73}.action-details{margin:0 0 10px 0;padding:10px 12px;border:1px dashed var(--border);border-radius:8px;background:#faf9f5;font-size:12px;color:#44525a}
    .action-result.ok{color:#1e5c4a}.action-result.error{color:#9a3412}
    .priority-badge{display:inline-flex;align-items:center;border-radius:999px;padding:3px 8px;font-size:11px;border:1px solid var(--border);margin-bottom:8px}.priority-badge.primary{color:#1e5c4a;border-color:#9bc2b3;background:#eef8f3}.priority-badge.secondary{color:#7c5a10;border-color:#ecd9a4;background:#fff8e1}
    .record-links{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px 0}.record-links button{padding:6px 9px;font-size:11px}
    .raw-json-panel{margin-top:12px;border:1px solid var(--border);border-radius:10px;background:#fbfaf6}
    .raw-json-panel summary{cursor:pointer;list-style:none;padding:10px 12px;font-size:12px;font-weight:600;color:#44525a}
    .raw-json-panel summary::-webkit-details-marker{display:none}
    .raw-json-panel[open] summary{border-bottom:1px solid var(--border)}
    .raw-json-panel pre{margin:0;padding:12px;background:transparent;border:none;max-height:320px;overflow:auto;font-size:11px}
    .worklist-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px 0}.worklist-toolbar button.active{background:#1e5c4a;color:#fff}.sla-badge{display:inline-flex;align-items:center;border-radius:999px;padding:3px 8px;font-size:11px;border:1px solid var(--border);margin-left:6px}
    .sla-badge.critical{color:#9a3412;border-color:#f5c0aa;background:#fff2ec}.sla-badge.attention{color:#7c5a10;border-color:#ecd9a4;background:#fff8e1}.sla-badge.normal{color:#1e5c4a;border-color:#9bc2b3;background:#eef8f3}
    .telemetry-panel{border:1px solid var(--border);border-radius:12px;padding:14px;background:#fcfbf7;margin:0 0 16px 0}.telemetry-panel h3{margin:0 0 8px 0;font-size:15px;color:var(--brand)}.telemetry-panel p{margin:0 0 10px 0;font-size:12px;color:#5d6b73}
    .action-feedback{border:1px solid #ecd9a4;border-radius:12px;padding:14px;background:linear-gradient(180deg,#fffdf3 0%,#fff8e8 100%);margin:0 0 16px 0}
    .action-feedback h3{margin:0 0 6px 0;font-size:15px;color:#7c5a10}
    .action-feedback p{margin:0 0 8px 0;font-size:12px;color:#5d6b73}
    .timeline-panel{border:1px solid var(--border);border-radius:12px;padding:14px;background:#fcfbf7;margin:0 0 16px 0}
    .timeline-panel h3{margin:0 0 6px 0;font-size:15px;color:var(--brand)}
    .timeline-panel p{margin:0 0 10px 0;font-size:12px;color:#5d6b73}
    .timeline-list{display:grid;gap:10px}
    .timeline-item{border-left:3px solid #d6d2c4;padding:0 0 0 12px}
    .timeline-item strong{display:block;font-size:12px;color:#1f2a30;margin-bottom:3px}
    .timeline-item span{display:block;font-size:11px;color:#6a777f;margin-bottom:3px}
    .timeline-item p{margin:0;font-size:12px;color:#52616a}
    .detail-panel{border:1px solid var(--border);border-radius:12px;padding:14px;background:#fcfbf7;margin:0 0 16px 0}
    .detail-panel h3{margin:0 0 6px 0;font-size:15px;color:var(--brand)}
    .detail-panel p{margin:0 0 10px 0;font-size:12px;color:#5d6b73}
    .detail-actions{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px 0}
    .detail-toolbar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px 0}
    .detail-recommendation{border:1px solid #9bc2b3;border-radius:12px;padding:12px;background:linear-gradient(180deg,#eef8f3 0%,#f7fcf9 100%);margin:0 0 12px 0}
    .detail-recommendation strong{display:block;font-size:13px;color:#1e5c4a;margin-bottom:4px}
    .detail-recommendation p{margin:0 0 8px 0;font-size:12px;color:#486057}
    .detail-checklist{border:1px solid #ecd9a4;border-radius:12px;padding:12px;background:linear-gradient(180deg,#fffdf3 0%,#fff8e8 100%);margin:0 0 12px 0}
    .detail-checklist h4{margin:0 0 8px 0;font-size:13px;color:#7c5a10}
    .detail-checklist ul{margin:0;padding-left:18px;display:grid;gap:6px}
    .detail-checklist li{font-size:12px;color:#5d6b73}
    .detail-checklist li.done{color:#1e5c4a}
    .detail-checklist li.todo{color:#9a3412}
    .detail-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px}
    .detail-item{border:1px dashed var(--border);border-radius:10px;padding:10px 12px;background:#fff}
    .detail-item strong{display:block;font-size:11px;color:#6a777f;margin-bottom:4px}
    .detail-item span{font-size:12px;color:#1f2a30;line-height:1.4}
    .section-copy{margin:0 0 14px 0;padding:12px 14px;border:1px dashed var(--border);border-radius:12px;background:#fbfaf6}
    .section-copy h3{margin:0 0 4px 0;font-size:15px;color:var(--brand)}
    .section-copy p{margin:0;font-size:12px;color:#5d6b73;line-height:1.45}
    button{border:1px solid var(--brand);background:var(--brand);color:#fff;border-radius:10px;padding:9px 12px;cursor:pointer;font-weight:600;transition:transform .16s ease,box-shadow .16s ease,background .16s ease}
    button:hover{transform:translateY(-1px);box-shadow:0 8px 18px rgba(30,92,74,.14)} button:disabled{cursor:not-allowed;transform:none;box-shadow:none}
    .secondary{background:#fff;color:var(--brand)}
    @media (max-width:1080px){.layout{grid-template-columns:1fr}.layout > .card:first-child{position:static}.container{padding:22px 16px 32px}}
    @media (max-width:920px){.overview{grid-template-columns:1fr}.source-grid,.action-grid,.stats{grid-template-columns:1fr}.actions{position:static;background:transparent}}
    @media (max-width:640px){.container{padding:18px 12px 24px}.card{padding:14px;border-radius:14px}.header{margin-bottom:16px}.overview-hero h2{font-size:22px}.badge{width:100%;justify-content:center}.detail-toolbar,.section-header,.source-meta,.record-head{align-items:flex-start}.record-badges,.detail-actions,.actions{width:100%}}
  </style>
</head>
<body>
  <main class="container">
    <header class="header">
      <div>
        <h1 style="margin:0">${pageTitle}</h1>
        <p style="margin:6px 0 0 0;color:#55636b;">${pageDescription}</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <span class="badge">API: ${status.apiBaseUrl}</span>
        <span class="badge">Request count: <span id="requestCount">${status.requestCount}</span></span>
        ${userBadge}
      </div>
    </header>
    <section class="layout">
      <article class="card">
        <h2>Rotas do Portal</h2>
        <ul class="nav">${navLinks}</ul>
        <hr style="border:none;border-top:1px solid var(--border);margin:14px 0;" />
        <p style="margin:0;font-size:13px;color:#5d6b73;">Health: <a href="/healthz">/healthz</a> | Ready: <a href="/readyz">/readyz</a> | Manifest: <a href="/manifest">/manifest</a></p>
      </article>
      <article class="card">
        <h2>Painel Operacional</h2>
        <div class="actions">
          <button id="refreshBtn">Atualizar dados</button>
          <button id="openRawBtn" class="secondary">Mostrar dados tecnicos</button>
          <a href="/portal-alerts/snapshot" class="badge">Gerar snapshot</a>
          <a href="/portal-alerts/export.json" class="badge">Exportar alertas JSON</a>
          <a href="/portal-alerts/export.csv" class="badge">Exportar alertas CSV</a>
        </div>
        <form id="filtersForm" class="filters">
          <label>Organizacao<input id="organizationId" value="${filters.organizationId ?? ''}" placeholder="Identificador da organizacao" /></label>
          <label>Franquia<input id="franchiseId" value="${filters.franchiseId ?? ''}" placeholder="Identificador da franquia" /></label>
          <label>Territorio<input id="territoryId" value="${filters.territoryId ?? ''}" placeholder="Identificador do territorio" /></label>
          <label>Data inicial<input id="startDate" type="date" value="${filters.startDate ?? ''}" /></label>
          <label>Data final<input id="endDate" type="date" value="${filters.endDate ?? ''}" /></label>
        </form>
        <section class="overview">
          <article id="overviewPanel" class="card overview-hero"></article>
          <div id="overviewSignals" class="overview-side"></div>
        </section>
        <div id="insightRail" class="insight-rail"></div>
        <div id="telemetryPanel" class="telemetry-panel"></div>
        <div id="actionFeedbackPanel"></div>
        <div id="detailPanel"></div>
        <div id="timelinePanel"></div>
        <div id="worklistPanel" class="action-sections"></div>
        <div id="actionPanel" class="action-sections"></div>
        <div id="stats" class="stats"></div>
        <div id="sources" class="source-grid"></div>
        <details id="jsonPanel" class="raw-json-panel">
          <summary>Dados tecnicos da rota</summary>
          <pre id="jsonOutput">Aguardando carga inicial...</pre>
        </details>
      </article>
    </section>
  </main>
  <script>
    const routeActions = ${JSON.stringify(activeActions)};
    const activeRouteLayout = ${JSON.stringify(activeLayout)};
    const draftStorageKey = 'portal-action-drafts:' + window.location.pathname;
    const portalPreferencesKey = 'portal-preferences:' + ${JSON.stringify(options.manifest.app)};
    const routePreferencesKey = portalPreferencesKey + ':route:' + window.location.pathname;
    const telemetryStorageKey = portalPreferencesKey + ':telemetry';
    let lastActionFeedback = null;
    let selectedTimelineContext = null;
    function loadPreferences() {
      try {
        return JSON.parse(window.localStorage.getItem(portalPreferencesKey) || '{}');
      } catch {
        return {};
      }
    }
    function savePreferences(nextPreferences) {
      const current = loadPreferences();
      window.localStorage.setItem(portalPreferencesKey, JSON.stringify({ ...current, ...nextPreferences }));
    }
    function loadRoutePreferences() {
      try {
        return JSON.parse(window.localStorage.getItem(routePreferencesKey) || '{}');
      } catch {
        return {};
      }
    }
    function saveRoutePreferences(nextPreferences) {
      const current = loadRoutePreferences();
      window.localStorage.setItem(routePreferencesKey, JSON.stringify({ ...current, ...nextPreferences }));
    }
    function loadSelectedTimelineContext() {
      const saved = loadRoutePreferences().selectedTimelineContext;
      return saved && typeof saved === 'object' ? saved : null;
    }
    function saveSelectedTimelineContext(context) {
      selectedTimelineContext = context;
      saveRoutePreferences({ selectedTimelineContext: context });
    }
    function clearSelectedTimelineContext() {
      selectedTimelineContext = null;
      const current = loadRoutePreferences();
      delete current.selectedTimelineContext;
      window.localStorage.setItem(routePreferencesKey, JSON.stringify(current));
    }
    function getAlertFilterMode() {
      return loadRoutePreferences().alertFilterMode || 'open';
    }
    function setAlertFilterMode(mode) {
      saveRoutePreferences({ alertFilterMode: mode });
    }
    function getAlertSortMode() {
      return loadRoutePreferences().alertSortMode || 'severity';
    }
    function setAlertSortMode(mode) {
      saveRoutePreferences({ alertSortMode: mode });
    }
    function loadTelemetry() {
      try {
        return JSON.parse(window.localStorage.getItem(telemetryStorageKey) || '{}');
      } catch {
        return {};
      }
    }
    function saveTelemetry(nextTelemetry) {
      const current = loadTelemetry();
      window.localStorage.setItem(telemetryStorageKey, JSON.stringify({ ...current, ...nextTelemetry }));
    }
    async function syncTelemetry() {
      const sessionKey = loadPreferences().telemetrySessionKey || 'browser';
      const response = await fetch('/portal-telemetry/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sessionKey,
          routes: loadTelemetry(),
        }),
      });
      if (!response.ok) {
        throw new Error('Falha ao sincronizar telemetria: ' + response.status);
      }
      return response.json();
    }
    async function fetchServerTelemetry() {
      const response = await fetch('/portal-telemetry');
      if (!response.ok) {
        throw new Error('Falha ao carregar telemetria consolidada: ' + response.status);
      }
      return response.json();
    }
    async function updateAlertResolution(alertId, status, comment) {
      const response = await fetch('/portal-alerts/resolve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ alertId, status, comment }),
      });
      if (!response.ok) {
        throw new Error('Falha ao atualizar alerta: ' + response.status);
      }
      return response.json();
    }
    function trackActionMetric(actionId, outcome) {
      const telemetry = loadTelemetry();
      const routeKey = window.location.pathname;
      const currentRoute = telemetry[routeKey] || { actions: {}, lastUsedAt: null };
      const currentAction = currentRoute.actions[actionId] || { successCount: 0, errorCount: 0, lastOutcome: null, lastUsedAt: null };
      if (outcome === 'success') {
        currentAction.successCount += 1;
      } else {
        currentAction.errorCount += 1;
      }
      currentAction.lastOutcome = outcome;
      currentAction.lastUsedAt = new Date().toISOString();
      currentRoute.actions[actionId] = currentAction;
      currentRoute.lastUsedAt = currentAction.lastUsedAt;
      telemetry[routeKey] = currentRoute;
      saveTelemetry(telemetry);
    }
    let worklistMode = loadPreferences().worklistMode || 'all';
    const knownRoutes = new Set(${JSON.stringify(options.manifest.routes)});
    function loadDrafts() {
      try {
        return JSON.parse(window.localStorage.getItem(draftStorageKey) || '{}');
      } catch {
        return {};
      }
    }
    function saveDraft(actionId, values) {
      const drafts = loadDrafts();
      drafts[actionId] = values;
      window.localStorage.setItem(draftStorageKey, JSON.stringify(drafts));
    }
    function clearDraft(actionId) {
      const drafts = loadDrafts();
      delete drafts[actionId];
      window.localStorage.setItem(draftStorageKey, JSON.stringify(drafts));
    }
    let telemetrySessionKey = loadPreferences().telemetrySessionKey;
    if (!telemetrySessionKey) {
      telemetrySessionKey = 'session-' + Math.random().toString(36).slice(2, 10);
      savePreferences({ telemetrySessionKey });
    }
    savePreferences({ lastRoute: window.location.pathname });
    if ((window.location.pathname === '/' || window.location.pathname === '/index')) {
      const preferredRoute = loadPreferences().lastRoute;
      if (preferredRoute && knownRoutes.has(preferredRoute)) {
        window.location.replace(preferredRoute);
      }
    }
    async function fetchPortalData() {
      const params = new URLSearchParams();
      params.set('route', window.location.pathname);
      for (const key of ['organizationId','franchiseId','territoryId','startDate','endDate']) {
        const value = document.getElementById(key)?.value;
        if (value) params.set(key, value);
      }
      const response = await fetch('/portal-data?' + params.toString());
      if (response.status === 401) {
        window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
        throw new Error('Sessao expirada.');
      }
      if (response.status === 403) throw new Error('Acesso negado para esta rota.');
      if (!response.ok) throw new Error('Falha ao carregar /portal-data: ' + response.status);
      return response.json();
    }
    async function fetchPortalWorklist() {
      const params = new URLSearchParams();
      for (const key of ['organizationId','franchiseId','territoryId','startDate','endDate']) {
        const value = document.getElementById(key)?.value;
        if (value) params.set(key, value);
      }
      const response = await fetch('/portal-worklist?' + params.toString());
      if (!response.ok) {
        throw new Error('Falha ao carregar pendencias: ' + response.status);
      }
      return response.json();
    }
    function getRecordsBySource(payload, sourcePath) {
      const source = payload?.sources?.find((item) => item.path === sourcePath);
      return Array.isArray(source?.records) ? source.records : [];
    }
    function humanizeToken(value) {
      const text = String(value || '').trim();
      if (!text) return '';
      const dictionary = {
        PENDING: 'Pendente',
        VALIDATED: 'Validado',
        REJECTED: 'Rejeitado',
        READY: 'Pronto',
        DISPATCHED: 'Em expedicao',
        DELIVERED: 'Entregue',
        CREATED: 'Criado',
        RESERVED: 'Reservado',
        RELEASED: 'Liberado',
        COMPLETED: 'Concluido',
        CANCELLED: 'Cancelado',
        SCHEDULED: 'Agendado',
        IN_PROGRESS: 'Em andamento',
        IN_TRANSIT: 'Em transito',
        PLANNED: 'Planejado',
        ACCEPTED: 'Aceito',
        REQUESTED: 'Solicitado',
        FULFILLED: 'Atendido',
        APPROVED: 'Aprovado',
        UNDER_REVIEW: 'Em revisao',
        RESOLVED: 'Resolvido',
        ACTIVE: 'Ativo',
        SUSPENDED: 'Suspenso',
        TERMINATED: 'Encerrado',
        EXPIRED: 'Expirado',
        DRAFT: 'Rascunho',
        PLATFORM_ADMIN: 'Administrador da plataforma',
        FRANCHISE_MANAGER: 'Gestor de franquia',
        FRANCHISE_OPERATOR: 'Operador de franquia',
        SUPPLIER_OPERATOR: 'Operador do fornecedor',
        PRODUCER_OPERATOR: 'Operador do produtor',
        TECHNICIAN: 'Tecnico',
        LOGISTICS_OPERATOR: 'Operador logistico',
        CUSTOMER: 'Cliente',
        CHECK_IN: 'Check-in',
        POSITION_UPDATE: 'Atualizacao de posicao',
        OCCURRENCE: 'Ocorrencia',
        DELIVERY_CONFIRMED: 'Entrega confirmada',
      };
      if (dictionary[text]) {
        return dictionary[text];
      }
      if (/^[A-Z0-9_]+$/.test(text)) {
        return text
          .toLowerCase()
          .split('_')
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(' ');
      }
      return text;
    }
    function humanizeValue(value, field) {
      if (value === undefined || value === null || value === '') return '';
      if (typeof value === 'string') {
        if (field && /(status|role|type|event)/i.test(field)) {
          return humanizeToken(value);
        }
        return value;
      }
      return String(value);
    }
    function resolveRecordLabel(record) {
      for (const key of ['code', 'routeCode', 'contractNumber', 'pickupCode', 'orderNumber', 'documentNumber', 'id']) {
        const value = getByPath(record, key) || getByPath(record, 'document.' + key);
        if (value) return String(value);
      }
      return 'registro';
    }
    function resolveRecordIdentifiers(record) {
      const keys = ['id', 'code', 'routeCode', 'contractNumber', 'pickupCode', 'orderNumber', 'documentNumber', 'document.documentNumber'];
      const identifiers = [];
      for (const key of keys) {
        const value = getByPath(record, key);
        if (value !== undefined && value !== null && String(value).trim()) {
          identifiers.push(String(value).trim());
        }
      }
      return Array.from(new Set(identifiers));
    }
    function buildRecordCardMarkup(className, sourcePath, record, innerMarkup) {
      const identifiers = resolveRecordIdentifiers(record);
      const activeTargetId = selectedTimelineContext?.targetId || lastActionFeedback?.targetId;
      const feedbackMatch = activeTargetId && identifiers.includes(String(activeTargetId));
      const currentStatus = getByPath(record, 'status') || getByPath(record, 'settlementStatus');
      const previousStatus = feedbackMatch ? lastActionFeedback?.previousStatus : null;
      const hasStatusTransition = feedbackMatch && previousStatus && currentStatus && String(previousStatus) !== String(currentStatus);
      return '<article class="' + className + (feedbackMatch ? ' recent-action' : '') + '" data-record-ids="' + escapeHtml(identifiers.join('|')) + '" data-source-path="' + escapeHtml(sourcePath) + '">' +
        innerMarkup +
        (feedbackMatch
          ? '<div class="recent-action-badge"><span class="chip warn">Atualizado agora</span>' +
            (hasStatusTransition
              ? '<span class="chip ok">' + escapeHtml(humanizeValue(previousStatus, 'status') + ' -> ' + humanizeValue(currentStatus, 'status')) + '</span>'
              : '') +
            '</div>'
          : '') +
        '</article>';
    }
    function buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, emptyText) {
      return buildRecordCardMarkup(
        'source-record-card domain',
        sourcePath,
        record,
        '<div class="record-head"><strong>' + escapeHtml(title) + '</strong><div class="record-badges">' + badges + '</div></div>' +
        (kpis ? '<div class="record-kpis">' + kpis + '</div>' : '') +
        '<div class="record-lines">' + (lines || '<div>' + escapeHtml(emptyText) + '</div>') + '</div>',
      );
    }
    function inferActionSourcePath(actionPath) {
      if (actionPath.startsWith('/receipts')) return 'receipts';
      if (actionPath.startsWith('/withdrawals')) return 'withdrawals';
      if (actionPath.startsWith('/dispatches')) return 'dispatches';
      if (actionPath.startsWith('/trips')) return 'trips';
      if (actionPath.startsWith('/tracking')) return 'trips';
      if (actionPath.startsWith('/approvals')) return 'approvals';
      if (actionPath.startsWith('/divergences')) return 'divergences';
      if (actionPath.startsWith('/technical/visits')) return 'technical/visits';
      if (actionPath.startsWith('/contracts')) return 'contracts';
      if (actionPath.startsWith('/suppliers')) return 'suppliers/supply-requests';
      if (actionPath.startsWith('/orders')) return 'orders';
      return null;
    }
    function describeSourceRecord(sourcePath, record) {
      const templates = {
        orders: ['status', 'customerCompany.tradeName', 'salesChannel'],
        receipts: ['status', 'document.documentNumber', 'issuerCompany.tradeName'],
        pickings: ['status', 'order.orderNumber', 'reservedAt'],
        dispatches: ['status', 'routeCode', 'responsibleName'],
        withdrawals: ['status', 'pickupCode', 'responsibleName'],
        trips: ['status', 'routeCode', 'driverName'],
        'technical/visits': ['status', 'scheduledAt', 'technicalCompany.tradeName'],
        divergences: ['status', 'severity', 'entityType'],
        approvals: ['status', 'entityType', 'requestedAt'],
        contracts: ['status', 'contractNumber', 'type'],
        'suppliers/supply-requests': ['status', 'originType', 'targetFranchiseId'],
        'inventory/movements': ['movementType', 'quantity', 'createdAt'],
        events: ['status', 'eventType', 'occurredAt'],
        evidences: ['type', 'createdAt', 'fileName'],
      };
      const selectedFields = templates[sourcePath] || ['status', 'createdAt'];
      const parts = selectedFields
        .map((field) => {
          const value = humanizeValue(getByPath(record, field), field);
          return value ? value : '';
        })
        .filter(Boolean);
      return parts.slice(0, 3).join(' | ');
    }
    function resolveDomainChipClass(value, field) {
      const normalized = String(value || '').toUpperCase();
      if (/status/i.test(field)) {
        if (['APPROVED', 'VALIDATED', 'RESOLVED', 'DELIVERED', 'FULFILLED', 'ACTIVE', 'COMPLETED'].includes(normalized)) return 'ok';
        if (['REJECTED', 'CANCELLED', 'SUSPENDED', 'TERMINATED', 'EXPIRED'].includes(normalized)) return 'error';
        return 'warn';
      }
      if (/severity|risk/i.test(field)) {
        if (['CRITICAL', 'HIGH'].includes(normalized)) return 'error';
        if (['MEDIUM', 'ATTENTION'].includes(normalized)) return 'warn';
        return 'ok';
      }
      return 'warn';
    }
    function buildDomainLines(entries) {
      return entries
        .filter((entry) => entry?.value !== undefined && entry?.value !== null && entry?.value !== '')
        .map((entry) => '<div><strong>' + escapeHtml(entry.label) + ':</strong> ' + escapeHtml(humanizeValue(entry.value, entry.field || entry.label)) + '</div>')
        .join('');
    }
    function buildDomainBadges(entries) {
      return entries
        .filter((entry) => entry?.value !== undefined && entry?.value !== null && entry?.value !== '')
        .map((entry) => '<span class="chip ' + resolveDomainChipClass(entry.value, entry.field || entry.label) + '">' + escapeHtml(entry.label + ': ' + humanizeValue(entry.value, entry.field || entry.label)) + '</span>')
        .join('');
    }
    function sumObjectValues(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return 0;
      }
      return Object.values(value).reduce((total, current) => total + Number(current || 0), 0);
    }
    function formatMetricValue(value) {
      if (value === undefined || value === null || value === '') {
        return '';
      }
      if (typeof value === 'number') {
        return Number.isInteger(value) ? String(value) : value.toFixed(2);
      }
      return humanizeValue(value);
    }
    function buildSummaryMetricCards(entries) {
      return entries
        .filter((entry) => entry?.value !== undefined && entry?.value !== null && entry?.value !== '')
        .map((entry) => '<article class="source-record-card domain"><div class="record-head"><strong>' + escapeHtml(entry.label) + '</strong></div><div class="record-kpis"><span class="chip ok">' + escapeHtml(formatMetricValue(entry.value)) + '</span></div>' + (entry.hint ? '<div class="record-lines"><div>' + escapeHtml(entry.hint) + '</div></div>' : '') + '</article>')
        .join('');
    }
    function buildReportSummaryCards(source) {
      const preview = source?.preview;
      if (!preview || typeof preview !== 'object' || Array.isArray(preview)) {
        return '';
      }
      if (source.path === 'reports/operations') {
        return buildSummaryMetricCards([
          { label: 'Supply requests', value: sumObjectValues(preview.supplyRequests?.byStatus), hint: 'Volume consolidado do abastecimento na janela atual.' },
          { label: 'Recebimentos', value: sumObjectValues(preview.receipts?.byStatus), hint: 'Entradas registradas e validadas na operacao.' },
          { label: 'Expedicoes', value: sumObjectValues(preview.dispatches?.byStatus), hint: 'Fluxo de saida e entrega considerado no consolidado.' },
          { label: 'Viagens', value: sumObjectValues(preview.trips?.byStatus), hint: 'Malha logistica acompanhada pelo relatorio.' },
          { label: 'Estoque disponivel', value: preview.inventory?.balances?.availableQty, hint: 'Saldo disponivel consolidado das franquias filtradas.' },
          { label: 'Estoque reservado', value: preview.inventory?.balances?.reservedQty, hint: 'Volume comprometido em separacao ou expedicao.' },
        ]);
      }
      if (source.path === 'reports/financial') {
        return buildSummaryMetricCards([
          { label: 'Bruto em settlement', value: preview.settlements?.totals?.grossAmount, hint: 'Valor bruto consolidado na janela selecionada.' },
          { label: 'Retido', value: preview.settlements?.totals?.retainedAmount, hint: 'Parcela ainda retida no fluxo financeiro.' },
          { label: 'Liberado', value: preview.settlements?.totals?.releasedAmount, hint: 'Montante ja liberado no settlement.' },
          { label: 'Settlements pendentes', value: preview.settlements?.pendingCount, hint: 'Itens aguardando fechamento financeiro.' },
          { label: 'Comissoes', value: preview.commissions?.totals?.amount, hint: 'Valor total de comissoes no periodo.' },
          { label: 'Comissoes pendentes', value: preview.commissions?.pendingCount, hint: 'Comissoes ainda aguardando resolucao.' },
        ]);
      }
      if (source.path === 'reports/compliance') {
        return buildSummaryMetricCards([
          { label: 'Divergencias', value: sumObjectValues(preview.divergences?.byStatus), hint: 'Desvios consolidados no periodo filtrado.' },
          { label: 'Abertas ha mais tempo', value: preview.divergences?.agedOpenCount, hint: 'Divergencias antigas ainda sem resolucao.' },
          { label: 'Aprovacoes', value: sumObjectValues(preview.approvals?.byStatus), hint: 'Fila consolidada de aprovacoes na governanca tecnica.' },
          { label: 'Visitas tecnicas', value: sumObjectValues(preview.technicalVisits?.byStatus), hint: 'Execucao de visitas tecnicas acompanhadas no periodo.' },
          { label: 'Contratos', value: sumObjectValues(preview.contracts?.byStatus), hint: 'Base contratual considerada pelo compliance.' },
          { label: 'Eventos de ledger', value: preview.ledger?.eventCount, hint: 'Eventos registrados na trilha de auditoria.' },
        ]);
      }
      if (source.path === 'reports/master') {
        return buildSummaryMetricCards([
          { label: 'Eventos operacionais', value: sumObjectValues(preview.events?.byStatus), hint: 'Eventos registrados na camada master.' },
          { label: 'Risco mapeado', value: sumObjectValues(preview.events?.byRisk), hint: 'Distribuicao consolidada dos niveis de risco.' },
          { label: 'Evidencias', value: sumObjectValues(preview.evidences?.byType), hint: 'Evidencias digitais vinculadas ao fluxo master.' },
          { label: 'Settlements master', value: sumObjectValues(preview.settlements?.byStatus), hint: 'Status de settlements observados pelo nucleo master.' },
          { label: 'Comissoes master', value: sumObjectValues(preview.commissions?.byStatus), hint: 'Comissoes sob monitoramento no consolidado master.' },
        ]);
      }
      if (source.path === 'reports/executive') {
        return buildSummaryMetricCards([
          { label: 'Pedidos', value: preview.orders?.total, hint: 'Volume total de pedidos no recorte atual.' },
          { label: 'Valor total', value: preview.orders?.amounts?.total, hint: 'Montante financeiro consolidado dos pedidos.' },
          { label: 'Contratos', value: sumObjectValues(preview.contracts?.byStatus), hint: 'Base contratual consolidada no relatorio executivo.' },
          { label: 'Participacoes', value: preview.participations?.totalAmount, hint: 'Soma das participacoes financeiras do ecossistema.' },
        ]);
      }
      return '';
    }
    function buildSpecializedRecordCard(sourcePath, record) {
      if (sourcePath === 'orders') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
          { label: 'Canal', value: getByPath(record, 'salesChannel'), field: 'salesChannel' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Cliente', value: getByPath(record, 'customerCompany.tradeName') || getByPath(record, 'customerCompanyId'), field: 'customerCompany.tradeName' },
        ]);
        const lines = buildDomainLines([
          { label: 'Pedido em', value: getByPath(record, 'createdAt') || getByPath(record, 'submittedAt'), field: 'createdAt' },
          { label: 'Valor bruto', value: getByPath(record, 'grossAmount'), field: 'grossAmount' },
          { label: 'Franquia', value: getByPath(record, 'franchise.tradeName') || getByPath(record, 'franchiseId'), field: 'franchiseId' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais deste pedido.');
      }
      if (sourcePath === 'receipts') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Documento', value: getByPath(record, 'document.documentNumber'), field: 'document.documentNumber' },
        ]);
        const lines = buildDomainLines([
          { label: 'Emissor', value: getByPath(record, 'issuerCompany.tradeName') || getByPath(record, 'issuerCompanyId'), field: 'issuerCompany.tradeName' },
          { label: 'Recebido em', value: getByPath(record, 'receivedAt') || getByPath(record, 'createdAt'), field: 'receivedAt' },
          { label: 'Franquia', value: getByPath(record, 'franchise.tradeName') || getByPath(record, 'franchiseId'), field: 'franchiseId' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais deste recebimento.');
      }
      if (sourcePath === 'dispatches') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
          { label: 'Rota', value: getByPath(record, 'routeCode'), field: 'routeCode' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Responsavel', value: getByPath(record, 'responsibleName'), field: 'responsibleName' },
        ]);
        const lines = buildDomainLines([
          { label: 'Planejado para', value: getByPath(record, 'plannedAt'), field: 'plannedAt' },
          { label: 'Entregue em', value: getByPath(record, 'deliveredAt'), field: 'deliveredAt' },
          { label: 'Viagem', value: getByPath(record, 'trip.routeCode') || getByPath(record, 'trip.id'), field: 'trip.id' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais desta expedicao.');
      }
      if (sourcePath === 'trips') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
          { label: 'Placa', value: getByPath(record, 'vehiclePlate'), field: 'vehiclePlate' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Motorista', value: getByPath(record, 'driverName'), field: 'driverName' },
        ]);
        const lines = buildDomainLines([
          { label: 'Expedicao', value: getByPath(record, 'dispatch.routeCode') || getByPath(record, 'dispatch.id'), field: 'dispatch.id' },
          { label: 'Inicio', value: getByPath(record, 'startedAt') || getByPath(record, 'plannedAt'), field: 'startedAt' },
          { label: 'Fim', value: getByPath(record, 'finishedAt'), field: 'finishedAt' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais desta viagem.');
      }
      if (sourcePath === 'technical/visits') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Empresa tecnica', value: getByPath(record, 'technicalCompany.tradeName') || getByPath(record, 'technicalCompanyId'), field: 'technicalCompany.tradeName' },
        ]);
        const lines = buildDomainLines([
          { label: 'Agendada para', value: getByPath(record, 'scheduledAt'), field: 'scheduledAt' },
          { label: 'Iniciada em', value: getByPath(record, 'startedAt'), field: 'startedAt' },
          { label: 'Concluida em', value: getByPath(record, 'finishedAt') || getByPath(record, 'completedAt'), field: 'finishedAt' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais desta visita tecnica.');
      }
      if (sourcePath === 'approvals') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
          { label: 'Tipo', value: getByPath(record, 'entityType'), field: 'type' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Solicitado em', value: getByPath(record, 'requestedAt'), field: 'requestedAt' },
        ]);
        const lines = buildDomainLines([
          { label: 'Item relacionado', value: getByPath(record, 'entityId'), field: 'entityId' },
          { label: 'Solicitado por', value: getByPath(record, 'requestedByUser.fullName') || getByPath(record, 'requestedByUserId'), field: 'requestedByUserId' },
          { label: 'Observacao', value: getByPath(record, 'comments'), field: 'comments' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem contexto adicional para esta aprovacao.');
      }
      if (sourcePath === 'divergences') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
          { label: 'Severidade', value: getByPath(record, 'severity'), field: 'severity' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Entidade', value: getByPath(record, 'entityType'), field: 'entityType' },
        ]);
        const lines = buildDomainLines([
          { label: 'Referencia', value: getByPath(record, 'entityId'), field: 'entityId' },
          { label: 'Detectada em', value: getByPath(record, 'detectedAt') || getByPath(record, 'createdAt'), field: 'detectedAt' },
          { label: 'Resolucao', value: getByPath(record, 'resolutionNotes'), field: 'resolutionNotes' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhes adicionais para esta divergencia.');
      }
      if (sourcePath === 'settlements') {
        const title = resolveRecordLabel(record);
        const badges = buildDomainBadges([
          { label: 'Status', value: getByPath(record, 'status'), field: 'status' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Bruto', value: getByPath(record, 'grossAmount'), field: 'grossAmount' },
          { label: 'Retido', value: getByPath(record, 'retainedAmount'), field: 'retainedAmount' },
          { label: 'Liberado', value: getByPath(record, 'releasedAmount'), field: 'releasedAmount' },
        ]);
        const lines = buildDomainLines([
          { label: 'Referencia', value: getByPath(record, 'referenceType'), field: 'referenceType' },
          { label: 'Item financeiro', value: getByPath(record, 'referenceId'), field: 'referenceId' },
          { label: 'Atualizado em', value: getByPath(record, 'updatedAt') || getByPath(record, 'createdAt'), field: 'updatedAt' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem detalhamento adicional deste settlement.');
      }
      if (sourcePath === 'portal-telemetry/network') {
        const title = String(getByPath(record, 'app') || 'portal');
        const badges = buildDomainBadges([
          { label: 'Erro', value: getByPath(record, 'errorRate') !== undefined ? Math.round(Number(getByPath(record, 'errorRate') || 0) * 100) + '%' : '', field: 'risk' },
          { label: 'Sessoes', value: getByPath(record, 'sessions'), field: 'sessions' },
        ]);
        const kpis = buildDomainBadges([
          { label: 'Usos', value: getByPath(record, 'totalCount'), field: 'totalCount' },
          { label: 'Maior rota', value: getByPath(record, 'busiestRoute.route'), field: 'busiestRoute.route' },
        ]);
        const lines = buildDomainLines([
          { label: 'Hotspot', value: getByPath(record, 'hotspotAction.actionId'), field: 'hotspotAction.actionId' },
          { label: 'Ultima sincronizacao', value: getByPath(record, 'updatedAt'), field: 'updatedAt' },
          { label: 'Portal', value: getByPath(record, 'portalUrl'), field: 'portalUrl' },
        ]);
        return buildGenericDomainCard(sourcePath, record, title, badges, kpis, lines, 'Sem sinais consolidados adicionais deste portal.');
      }
      return '';
    }
    function buildOperationalRecordCards(source) {
      if (!Array.isArray(source?.records) || !source.records.length) {
        return '';
      }
      const cards = source.records.slice(0, 3).map((record) => {
        const specialized = buildSpecializedRecordCard(source.path, record);
        if (specialized) {
          return specialized;
        }
        const title = resolveRecordLabel(record);
        const description = describeSourceRecord(source.path, record);
        return buildRecordCardMarkup('source-record-card', source.path, record, '<strong>' + escapeHtml(title) + '</strong><p>' + escapeHtml(description || 'Sem detalhes operacionais adicionais.') + '</p>');
      }).join('');
      return cards ? '<div class="source-record-grid">' + cards + '</div>' : '';
    }
    function resolveActionTargetsForSource(action, sourcePath) {
      const directField = action.fields.find((field) => field.optionsSource?.sourcePath === sourcePath);
      if (directField) {
        return [{ fieldName: directField.name, valueField: directField.optionsSource.valueField || 'id', actionId: action.id }];
      }
      if (action.availability?.sourcePath === sourcePath) {
        return [{ fieldName: action.availability.formField || 'id', valueField: action.availability.recordIdField || 'id', actionId: action.id }];
      }
      return [];
    }
    function prefillActionFromRecord(actionId, fieldName, value) {
      const form = document.querySelector('form[data-action-id="' + actionId + '"]');
      if (!form) return;
      const field = form.querySelector('[name="' + fieldName + '"]');
      if (!field) return;
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function getSelectedRecord(action, form, payload) {
      for (const field of action.fields) {
        if (!field.optionsSource) continue;
        const currentValue = form?.querySelector('[name="' + field.name + '"]')?.value?.trim();
        if (!currentValue) continue;
        const valueField = field.optionsSource.valueField || 'id';
        const records = getRecordsBySource(payload, field.optionsSource.sourcePath);
        const record = records.find((item) => String(getByPath(item, valueField) ?? '') === currentValue);
        if (record) {
          return { field, record };
        }
      }
      return null;
    }
    function applyAutoFill(action, form, payload) {
      for (const field of action.fields) {
        if (!field.optionsSource?.autoFill?.length) continue;
        const selectedValue = form?.querySelector('[name="' + field.name + '"]')?.value?.trim();
        if (!selectedValue) continue;
        const valueField = field.optionsSource.valueField || 'id';
        const records = getRecordsBySource(payload, field.optionsSource.sourcePath);
        const record = records.find((item) => String(getByPath(item, valueField) ?? '') === selectedValue);
        if (!record) continue;
        for (const mapping of field.optionsSource.autoFill) {
          const target = form?.querySelector('[name="' + mapping.targetField + '"]');
          if (!target) continue;
          const nextValue = getByPath(record, mapping.sourceField);
          if (nextValue !== undefined && nextValue !== null && !String(target.value || '').trim()) {
            target.value = String(nextValue);
          }
        }
      }
    }
    function buildActionDetails(action, form, payload) {
      const selected = getSelectedRecord(action, form, payload);
      if (!selected?.field?.optionsSource?.detailsFields?.length) {
        return '';
      }
      const lines = selected.field.optionsSource.detailsFields
        .map((item) => {
          const value = getByPath(selected.record, item.field);
          return value === undefined || value === null || value === ''
            ? ''
            : '<div><strong>' + item.label + ':</strong> ' + humanizeValue(value, item.field) + '</div>';
        })
        .filter(Boolean)
        .join('');
      return lines ? '<div class="action-details">' + lines + '</div>' : '';
    }
    function evaluateActionAvailability(action, payload) {
      if (!action.availability) {
        return { enabled: true, hidden: false, message: action.description || '' };
      }
      const availability = action.availability;
      const records = getRecordsBySource(payload, availability.sourcePath);
      const statusField = availability.statusField || 'status';
      const recordIdField = availability.recordIdField || 'id';
      const formField = availability.formField || 'id';
      const helperText = availability.helperText || action.description || '';
      const eligibleRecords = availability.allowedStatuses?.length
        ? records.filter((record) => availability.allowedStatuses.includes(String(record?.[statusField] ?? '')))
        : records;
      const activeForm = document.querySelector('form[data-action-id="' + action.id + '"]');
      const selectedId = activeForm?.querySelector('[name="' + formField + '"]')?.value?.trim();

      if (availability.hideWhenUnavailable && eligibleRecords.length === 0) {
        return { enabled: false, hidden: true, message: helperText };
      }

      if (!selectedId || !availability.allowedStatuses?.length) {
        if (availability.allowedStatuses?.length) {
          return {
            enabled: eligibleRecords.length > 0,
            hidden: false,
            message:
              eligibleRecords.length > 0
              ? helperText + ' Status elegiveis: ' + availability.allowedStatuses.join(', ') + '.'
                .replace(availability.allowedStatuses.join(', '), availability.allowedStatuses.map((status) => humanizeToken(status)).join(', '))
                : 'Nenhum registro elegivel encontrado nos dados carregados.',
          };
        }
        return { enabled: true, hidden: false, message: helperText };
      }

      const matchedRecord = records.find((record) => String(record?.[recordIdField] ?? '') === selectedId);
      if (!matchedRecord) {
        return {
          enabled: false,
          hidden: false,
          message: 'Selecione um registro valido entre os dados carregados para liberar esta acao.',
        };
      }

      const currentStatus = String(matchedRecord?.[statusField] ?? '');
      const enabled = availability.allowedStatuses.includes(currentStatus);
      return {
        enabled,
        hidden: false,
        message: enabled
          ? helperText + ' Status atual: ' + humanizeToken(currentStatus) + '.'
          : 'Acao indisponivel para o status atual: ' + humanizeToken(currentStatus) + '. Esperado: ' + availability.allowedStatuses.map((status) => humanizeToken(status)).join(', ') + '.',
      };
    }
    function summarizeActions(actions) {
      const enabledCount = actions.filter((item) => item.availability.enabled).length;
      if (!actions.length) {
        return 'Nenhuma acao configurada para esta rota.';
      }
      if (!enabledCount) {
        return 'Nao ha acoes prontas para execucao imediata com os dados atuais.';
      }
      return enabledCount + ' acao(oes) pronta(s) para execucao imediata.';
    }
    function isSectionCollapsed(groupKey) {
      const collapsedGroups = loadRoutePreferences().collapsedGroups || [];
      return collapsedGroups.includes(groupKey);
    }
    function toggleSection(groupKey) {
      const preferences = loadRoutePreferences();
      const collapsedGroups = new Set(preferences.collapsedGroups || []);
      if (collapsedGroups.has(groupKey)) {
        collapsedGroups.delete(groupKey);
      } else {
        collapsedGroups.add(groupKey);
      }
      saveRoutePreferences({ collapsedGroups: Array.from(collapsedGroups) });
    }
    function getPreferredActionId(actions) {
      const pinnedActionId = loadRoutePreferences().pinnedActionId;
      if (pinnedActionId && actions.some((item) => item.action.id === pinnedActionId)) {
        return pinnedActionId;
      }
      return actions.find((item) => item.availability.enabled && (item.action.priority || 'secondary') === 'primary')?.action.id;
    }
    function classifyWorklistItem(item) {
      if ((item.oldestPendingAgeHours ?? 0) >= 48) return { label: 'SLA estourado', className: 'critical' };
      if ((item.oldestPendingAgeHours ?? 0) >= 24) return { label: 'SLA em risco', className: 'attention' };
      if (item.priority === 'primary' && item.eligibleCount >= 3) return { label: 'Urgente', className: 'critical' };
      if (item.priority === 'primary' || item.eligibleCount >= 2) return { label: 'Atencao', className: 'attention' };
      return { label: 'Estavel', className: 'normal' };
    }
    function filterWorklistItems(items) {
      if (worklistMode === 'urgent') {
        return items.filter((item) => classifyWorklistItem(item).className !== 'normal');
      }
      if (worklistMode === 'same-route') {
        return items.filter((item) => item.route === window.location.pathname);
      }
      if (worklistMode === 'blocked') {
        return items.filter((item) => item.priority !== 'primary');
      }
      return items;
    }
    function renderWorklist(worklist) {
      const container = document.getElementById('worklistPanel');
      container.innerHTML = '';
      const layout = getRouteLayout();
      const worklistTitle = layout.worklistTitle || 'Minhas pendencias';
      const worklistDescription = layout.worklistDescription || 'Itens acionaveis em todo o portal para o usuario atual.';
      const emptyWorklistMessage = layout.emptyWorklistMessage || 'Nenhuma pendencia acionavel encontrada com os filtros atuais.';
      const items = filterWorklistItems(worklist?.items || []);
      const toolbar = '<div class="worklist-toolbar"><button type="button" class="secondary ' + (worklistMode === 'all' ? 'active' : '') + '" data-worklist-mode="all">Todas</button><button type="button" class="secondary ' + (worklistMode === 'urgent' ? 'active' : '') + '" data-worklist-mode="urgent">So urgentes</button><button type="button" class="secondary ' + (worklistMode === 'same-route' ? 'active' : '') + '" data-worklist-mode="same-route">So minha rota</button><button type="button" class="secondary ' + (worklistMode === 'blocked' ? 'active' : '') + '" data-worklist-mode="blocked">So bloqueios</button></div>';
      if (!items.length) {
        container.innerHTML = '<section class="action-section"><h3>' + escapeHtml(worklistTitle) + '</h3>' + toolbar + '<p>' + escapeHtml(emptyWorklistMessage) + '</p></section>';
        for (const button of container.querySelectorAll('[data-worklist-mode]')) {
          button.addEventListener('click', () => {
            worklistMode = button.dataset.worklistMode;
            savePreferences({ worklistMode });
            renderWorklist(worklist);
          });
        }
        return;
      }
      const grouped = new Map();
      for (const item of items) {
        if (!grouped.has(item.route)) {
          grouped.set(item.route, []);
        }
        grouped.get(item.route).push(item);
      }
      let first = true;
      for (const [route, items] of grouped.entries()) {
        const section = document.createElement('section');
        section.className = 'action-section';
        const rows = items
          .map((item) => {
            const urgency = classifyWorklistItem(item);
            const ageLabel = item.oldestPendingAgeHours !== undefined ? ' | pendencia mais antiga: ' + item.oldestPendingAgeHours + 'h' : '';
            return '<div class="source-meta"><a href="' + route + '"><strong>' + item.label + '</strong></a><span><span class="chip ' + (item.priority === 'primary' ? 'ok' : '') + '">' + item.eligibleCount + ' pronto(s)</span><span class="sla-badge ' + urgency.className + '">' + urgency.label + '</span></span></div><p style="margin:0 0 8px 0;font-size:12px;color:#5d6b73;">' + item.group + ' | ' + item.routeTitle + ageLabel + '</p>';
          })
          .join('');
        section.innerHTML = '<h3>' + escapeHtml(worklistTitle) + '</h3>' + (first ? toolbar : '') + '<p>' + escapeHtml(worklistDescription) + '</p>' + rows;
        container.appendChild(section);
        first = false;
      }
      for (const button of container.querySelectorAll('[data-worklist-mode]')) {
        button.addEventListener('click', () => {
          worklistMode = button.dataset.worklistMode;
          savePreferences({ worklistMode });
          renderWorklist(worklist);
        });
      }
    }
    function renderTelemetry(localTelemetry, serverTelemetry) {
      const container = document.getElementById('telemetryPanel');
      const telemetry = localTelemetry?.[window.location.pathname];
      const consolidatedRoute = serverTelemetry?.summary?.routes?.find((item) => item.route === window.location.pathname);
      if (!telemetry?.actions || !Object.keys(telemetry.actions).length) {
        const consolidatedHint = consolidatedRoute
          ? '<p>Consolidado no portal: ' + consolidatedRoute.totalCount + ' uso(s), ' + consolidatedRoute.errorCount + ' erro(s), ultima atividade em ' + (consolidatedRoute.lastUsedAt || 'n/d') + '.</p>'
          : '<p>Ainda nao ha uso registrado nesta rota.</p>';
        container.innerHTML = '<h3>Telemetria do portal</h3>' + consolidatedHint;
        return;
      }
      const rows = Object.entries(telemetry.actions)
        .sort((left, right) => {
          const leftTotal = left[1].successCount + left[1].errorCount;
          const rightTotal = right[1].successCount + right[1].errorCount;
          return rightTotal - leftTotal;
        })
        .slice(0, 5)
        .map(([actionId, metrics]) =>
          '<div class="source-meta"><strong>' + actionId + '</strong><span><span class="chip ok">' + metrics.successCount + ' sucesso(s)</span><span class="chip error">' + metrics.errorCount + ' erro(s)</span></span></div><p style="margin:0 0 8px 0;font-size:12px;color:#5d6b73;">Ultimo uso: ' + (metrics.lastUsedAt || 'n/d') + ' | ultimo resultado: ' + (metrics.lastOutcome || 'n/d') + '</p>'
        )
        .join('');
      const consolidatedSummary = consolidatedRoute
        ? '<p>Consolidado no portal: ' + consolidatedRoute.totalCount + ' uso(s), ' + consolidatedRoute.errorCount + ' erro(s), ' + (serverTelemetry?.summary?.sessions || 0) + ' sessao(oes) sincronizada(s).</p>'
        : '<p>Resumo das acoes mais usadas nesta rota no navegador atual.</p>';
      container.innerHTML = '<h3>Telemetria do portal</h3>' + consolidatedSummary + rows;
    }
    function renderActionFeedback() {
      const container = document.getElementById('actionFeedbackPanel');
      if (!container) return;
      if (!lastActionFeedback) {
        container.innerHTML = '';
        return;
      }
      const responseBits = [];
      if (lastActionFeedback.responsePreview?.id) {
        responseBits.push('ID ' + lastActionFeedback.responsePreview.id);
      }
      if (lastActionFeedback.responsePreview?.status) {
        responseBits.push('status ' + humanizeValue(lastActionFeedback.responsePreview.status, 'status'));
      }
      if (lastActionFeedback.responsePreview?.routeCode) {
        responseBits.push('rota ' + lastActionFeedback.responsePreview.routeCode);
      }
      container.innerHTML =
        '<section class="action-feedback">' +
        '<h3>Ultima acao executada</h3>' +
        '<p><strong>' + escapeHtml(lastActionFeedback.label) + '</strong> concluida em ' + escapeHtml(lastActionFeedback.completedAt || 'agora') + '.</p>' +
        '<p>' + escapeHtml(lastActionFeedback.message || 'Acao concluida com sucesso.') + (responseBits.length ? ' Resultado: ' + escapeHtml(responseBits.join(' | ')) + '.' : '') + '</p>' +
        '<p>O item tratado foi destacado na leitura operacional sempre que ele voltou nas fontes carregadas desta rota.</p>' +
        '</section>';
    }
    function inferTimelineEntries(payload) {
      const activeContext = selectedTimelineContext || lastActionFeedback;
      if (!activeContext?.targetId) {
        return [];
      }
      const targetId = String(activeContext.targetId);
      const sourcePath = activeContext.sourcePath;
      const records = sourcePath ? getRecordsBySource(payload, sourcePath) : [];
      const currentRecord = records.find((record) => resolveRecordIdentifiers(record).includes(targetId)) || null;
      const events = getRecordsBySource(payload, 'events')
        .filter((record) => {
          const entityId = getByPath(record, 'entityId');
          return entityId !== undefined && entityId !== null && String(entityId) === targetId;
        })
        .map((record) => ({
          kind: 'Evento',
          when: getByPath(record, 'occurredAt') || getByPath(record, 'createdAt'),
          title: humanizeValue(getByPath(record, 'eventType') || getByPath(record, 'status') || 'Evento operacional', 'eventType'),
          detail: humanizeValue(getByPath(record, 'status') || getByPath(record, 'riskLevel') || '', 'status'),
        }));
      const evidences = getRecordsBySource(payload, 'evidences')
        .filter((record) => {
          const entityId = getByPath(record, 'entityId') || getByPath(record, 'relatedEntityId');
          return entityId !== undefined && entityId !== null && String(entityId) === targetId;
        })
        .map((record) => ({
          kind: 'Evidencia',
          when: getByPath(record, 'createdAt'),
          title: humanizeValue(getByPath(record, 'type') || getByPath(record, 'evidenceType') || 'Evidencia', 'type'),
          detail: humanizeValue(getByPath(record, 'fileName') || getByPath(record, 'hash') || '', 'fileName'),
        }));
      const statusChange = currentRecord && activeContext.previousStatus
        ? [{
            kind: 'Mudanca de status',
            when: activeContext.completedAt,
            title: humanizeValue(activeContext.previousStatus, 'status') + ' -> ' + humanizeValue(getByPath(currentRecord, 'status') || getByPath(currentRecord, 'settlementStatus') || activeContext.previousStatus, 'status'),
            detail: activeContext.label,
          }]
        : [];
      return [...statusChange, ...events, ...evidences]
        .filter((entry) => entry.title)
        .sort((left, right) => (Date.parse(String(right.when || '')) || 0) - (Date.parse(String(left.when || '')) || 0))
        .slice(0, 6);
    }
    function resolveActiveRecord(payload) {
      const activeContext = selectedTimelineContext || lastActionFeedback;
      if (!activeContext?.targetId || !activeContext?.sourcePath) {
        return null;
      }
      const targetId = String(activeContext.targetId);
      const records = getRecordsBySource(payload, activeContext.sourcePath);
      return records.find((record) => resolveRecordIdentifiers(record).includes(targetId)) || null;
    }
    function resolveDetailActionTargets(payload) {
      const activeContext = selectedTimelineContext || lastActionFeedback;
      const record = resolveActiveRecord(payload);
      if (!activeContext?.sourcePath || !record) {
        return [];
      }
      const candidates = [];
      for (const action of routeActions) {
        for (const target of resolveActionTargetsForSource(action, activeContext.sourcePath)) {
          const recordValue = getByPath(record, target.valueField);
          if (!recordValue) continue;
          const availability = evaluateActionAvailability(action, payload);
          candidates.push({
            actionId: action.id,
            label: action.label,
            fieldName: target.fieldName,
            value: String(recordValue),
            priority: action.priority || 'secondary',
            enabled: availability.enabled,
            message: availability.message,
          });
        }
      }
      return candidates.sort((left, right) => {
        if (left.enabled !== right.enabled) {
          return left.enabled ? -1 : 1;
        }
        if (left.priority !== right.priority) {
          return left.priority === 'primary' ? -1 : 1;
        }
        return left.label.localeCompare(right.label);
      });
    }
    function inferDetailFields(sourcePath, record) {
      const fieldMap = {
        orders: [
          ['Status', 'status'],
          ['Cliente', 'customerCompany.tradeName'],
          ['Franquia', 'franchise.tradeName'],
          ['Canal', 'salesChannel'],
          ['Valor bruto', 'grossAmount'],
          ['Criado em', 'createdAt'],
        ],
        receipts: [
          ['Status', 'status'],
          ['Documento', 'document.documentNumber'],
          ['Emissor', 'issuerCompany.tradeName'],
          ['Franquia', 'franchise.tradeName'],
          ['Recebido em', 'receivedAt'],
        ],
        dispatches: [
          ['Status', 'status'],
          ['Rota', 'routeCode'],
          ['Responsavel', 'responsibleName'],
          ['Planejado para', 'plannedAt'],
          ['Entregue em', 'deliveredAt'],
        ],
        trips: [
          ['Status', 'status'],
          ['Placa', 'vehiclePlate'],
          ['Motorista', 'driverName'],
          ['Expedicao', 'dispatch.routeCode'],
          ['Inicio', 'startedAt'],
          ['Fim', 'finishedAt'],
        ],
        'technical/visits': [
          ['Status', 'status'],
          ['Empresa tecnica', 'technicalCompany.tradeName'],
          ['Agendada para', 'scheduledAt'],
          ['Iniciada em', 'startedAt'],
          ['Concluida em', 'finishedAt'],
        ],
        approvals: [
          ['Status', 'status'],
          ['Tipo', 'entityType'],
          ['Item relacionado', 'entityId'],
          ['Solicitado em', 'requestedAt'],
          ['Comentarios', 'comments'],
        ],
        divergences: [
          ['Status', 'status'],
          ['Severidade', 'severity'],
          ['Entidade', 'entityType'],
          ['Referencia', 'entityId'],
          ['Detectada em', 'detectedAt'],
          ['Resolucao', 'resolutionNotes'],
        ],
        settlements: [
          ['Status', 'settlementStatus'],
          ['Bruto', 'grossAmount'],
          ['Retido', 'retainedAmount'],
          ['Liberado', 'releasedAmount'],
          ['Referencia', 'referenceType'],
          ['Atualizado em', 'updatedAt'],
        ],
      };
      const selectedFields = fieldMap[sourcePath] || [
        ['Status', 'status'],
        ['Identificador', 'id'],
        ['Criado em', 'createdAt'],
        ['Atualizado em', 'updatedAt'],
      ];
      return selectedFields
        .map(([label, field]) => ({
          label,
          value: getByPath(record, field),
          field,
        }))
        .filter((entry) => entry.value !== undefined && entry.value !== null && entry.value !== '');
    }
    function inferChecklistItems(sourcePath, record) {
      const status = String(getByPath(record, 'status') || getByPath(record, 'settlementStatus') || '').toUpperCase();
      const hasEvidence = Boolean(getByPath(record, 'evidenceCount')) || Boolean(getByPath(record, 'fileName'));
      const bySource = {
        receipts: [
          { label: 'Recebimento registrado', done: true },
          { label: 'Conferencia documental concluida', done: status !== 'PENDING' },
          { label: 'Entrada validada no estoque', done: status === 'VALIDATED' },
        ],
        dispatches: [
          { label: 'Expedicao aberta', done: true },
          { label: 'Saida associada a rota', done: Boolean(getByPath(record, 'routeCode')) },
          { label: 'Entrega confirmada', done: status === 'DELIVERED' },
        ],
        trips: [
          { label: 'Viagem planejada', done: ['PLANNED', 'IN_TRANSIT', 'COMPLETED'].includes(status) },
          { label: 'Viagem iniciada', done: ['IN_TRANSIT', 'COMPLETED'].includes(status) },
          { label: 'Viagem concluida', done: status === 'COMPLETED' },
        ],
        'technical/visits': [
          { label: 'Visita agendada', done: Boolean(getByPath(record, 'scheduledAt')) || ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].includes(status) },
          { label: 'Execucao em campo iniciada', done: ['IN_PROGRESS', 'COMPLETED'].includes(status) },
          { label: 'Evidencia vinculada', done: hasEvidence },
          { label: 'Fechamento tecnico concluido', done: status === 'COMPLETED' },
        ],
        approvals: [
          { label: 'Aprovacao solicitada', done: true },
          { label: 'Analise em andamento', done: status !== 'PENDING' },
          { label: 'Decisao registrada', done: ['APPROVED', 'REJECTED', 'CANCELLED'].includes(status) },
        ],
        divergences: [
          { label: 'Divergencia aberta', done: true },
          { label: 'Em revisao tecnica', done: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESOLVED'].includes(status) },
          { label: 'Resolucao registrada', done: ['APPROVED', 'REJECTED', 'RESOLVED'].includes(status) },
        ],
        settlements: [
          { label: 'Settlement gerado', done: true },
          { label: 'Retencao calculada', done: Number(getByPath(record, 'retainedAmount') || 0) > 0 || status !== 'PENDING' },
          { label: 'Liberacao concluida', done: ['RELEASED', 'COMPLETED'].includes(status) || Number(getByPath(record, 'releasedAmount') || 0) > 0 },
        ],
        orders: [
          { label: 'Pedido registrado', done: true },
          { label: 'Fluxo operacional iniciado', done: status !== 'DRAFT' },
          { label: 'Pedido concluido', done: ['COMPLETED', 'DELIVERED'].includes(status) },
        ],
      };
      return bySource[sourcePath] || [
        { label: 'Registro carregado', done: true },
        { label: 'Status atual analisado', done: Boolean(status) },
      ];
    }
    function renderDetailPanel(payload) {
      const container = document.getElementById('detailPanel');
      if (!container) return;
      const activeContext = selectedTimelineContext || lastActionFeedback;
      const record = resolveActiveRecord(payload);
      if (!activeContext || !record) {
        container.innerHTML = '';
        return;
      }
      const detailFields = inferDetailFields(activeContext.sourcePath, record);
      const detailActions = resolveDetailActionTargets(payload);
      const recommendedAction = detailActions[0];
      const checklistItems = inferChecklistItems(activeContext.sourcePath, record);
      container.innerHTML =
        '<section class="detail-panel">' +
        '<div class="detail-toolbar"><div><h3>Detalhe do item selecionado</h3><p>Resumo operacional estruturado do registro ativo nesta rota.</p></div><button type="button" class="secondary" id="clearDetailContextBtn">Limpar contexto</button></div>' +
        (recommendedAction
          ? '<div class="detail-recommendation">' +
            '<strong>Acao recomendada: ' + escapeHtml(recommendedAction.label) + '</strong>' +
            '<p>' + escapeHtml(recommendedAction.enabled ? (recommendedAction.message || 'Acao pronta para execucao neste status.') : 'Ainda nao liberada para o status atual deste item.') + '</p>' +
            '<button type="button" class="secondary detail-action-link" data-action-id="' + escapeHtml(recommendedAction.actionId) + '" data-field-name="' + escapeHtml(recommendedAction.fieldName) + '" data-value="' + escapeHtml(recommendedAction.value) + '"' + (recommendedAction.enabled ? '' : ' disabled') + '>Abrir acao recomendada</button>' +
            '</div>'
          : '') +
        (checklistItems.length
          ? '<section class="detail-checklist"><h4>Proximos passos do item</h4><ul>' +
            checklistItems
              .map((item) => '<li class="' + (item.done ? 'done' : 'todo') + '">' + escapeHtml((item.done ? 'Concluido: ' : 'Pendente: ') + item.label) + '</li>')
              .join('') +
            '</ul></section>'
          : '') +
        (detailActions.length
          ? '<div class="detail-actions">' +
            detailActions
              .slice(1, 4)
              .map((item) => '<button type="button" class="secondary detail-action-link" data-action-id="' + escapeHtml(item.actionId) + '" data-field-name="' + escapeHtml(item.fieldName) + '" data-value="' + escapeHtml(item.value) + '">Abrir ' + escapeHtml(item.label) + '</button>')
              .join('') +
            '</div>'
          : '') +
        '<div class="detail-grid">' +
        detailFields
          .map((entry) => '<article class="detail-item"><strong>' + escapeHtml(entry.label) + '</strong><span>' + escapeHtml(humanizeValue(entry.value, entry.field)) + '</span></article>')
          .join('') +
        '</div>' +
        '</section>';
      const clearButton = container.querySelector('#clearDetailContextBtn');
      if (clearButton) {
        clearButton.addEventListener('click', () => {
          clearSelectedTimelineContext();
          renderDetailPanel(payload);
          renderTimeline(payload);
          renderSources(payload);
        });
      }
      for (const button of container.querySelectorAll('.detail-action-link')) {
        button.addEventListener('click', () => {
          prefillActionFromRecord(button.dataset.actionId, button.dataset.fieldName, button.dataset.value);
        });
      }
    }
    function renderTimeline(payload) {
      const container = document.getElementById('timelinePanel');
      if (!container) return;
      const entries = inferTimelineEntries(payload);
      if (!entries.length) {
        container.innerHTML = '';
        return;
      }
      const activeContext = selectedTimelineContext || lastActionFeedback;
      container.innerHTML =
        '<section class="timeline-panel">' +
        '<h3>Linha do tempo do item tratado</h3>' +
        '<p>Eventos, evidencias e marcos recentes ligados a ' + escapeHtml(String(activeContext?.label || 'este item')) + ' nesta rota.</p>' +
        '<div class="timeline-list">' +
        entries
          .map((entry) => '<article class="timeline-item"><strong>' + escapeHtml(entry.kind + ': ' + entry.title) + '</strong><span>' + escapeHtml(String(entry.when || 'Sem data')) + '</span><p>' + escapeHtml(String(entry.detail || '')) + '</p></article>')
          .join('') +
        '</div>' +
        '</section>';
    }
    function summarizePayload(payload, worklist) {
      const sources = payload?.sources || [];
      const totalRecords = sources.reduce((sum, source) => sum + Number(source?.count || 0), 0);
      const sourceCount = sources.length;
      const healthySources = sources.filter((source) => source?.ok).length;
      const failedSources = sourceCount - healthySources;
      const pendingItems = (worklist?.items || []).reduce((sum, item) => sum + Number(item?.eligibleCount || 0), 0);
      const criticalItems = (worklist?.items || []).filter((item) => classifyWorklistItem(item).className === 'critical').length;
      const primaryPending = (worklist?.items || []).filter((item) => item.priority === 'primary').length;
      return {
        totalRecords,
        sourceCount,
        healthySources,
        failedSources,
        pendingItems,
        criticalItems,
        primaryPending,
      };
    }
    function getRouteLayout() {
      return activeRouteLayout || {};
    }
    function renderOverview(payload, worklist) {
      const summary = summarizePayload(payload, worklist);
      const overviewPanel = document.getElementById('overviewPanel');
      const overviewSignals = document.getElementById('overviewSignals');
      const layout = getRouteLayout();
      overviewPanel.innerHTML =
        '<h2>' + escapeHtml(layout.heroTitle || document.title) + '</h2>' +
        '<p>' + escapeHtml(layout.heroDescription || 'Visao operacional consolidada da rota atual, com dados carregados, pendencias acionaveis e saude das fontes integradas.') + '</p>' +
        '<div class="overview-meta">' +
        '<span class="badge">Fontes: ' + summary.sourceCount + '</span>' +
        '<span class="badge">Registros carregados: ' + summary.totalRecords + '</span>' +
        '<span class="badge">Pendencias acionaveis: ' + summary.pendingItems + '</span>' +
        '</div>';
      const signalCards = [
        {
          label: 'Saude das fontes',
          value: summary.failedSources > 0 ? summary.failedSources + ' falha(s)' : summary.healthySources + ' ok',
          hint: summary.failedSources > 0 ? 'Ha integracoes que precisam de atencao.' : 'Carga de dados estabilizada.',
        },
        {
          label: 'Pendencias criticas',
          value: String(summary.criticalItems),
          hint: summary.criticalItems > 0 ? 'Existem gargalos com risco ou SLA alto.' : 'Sem pendencias criticas nesta rota.',
        },
        {
          label: 'Fila prioritaria',
          value: String(summary.primaryPending),
          hint: summary.primaryPending > 0 ? 'Acoes principais disponiveis para execucao.' : 'Nenhuma acao primaria disponivel agora.',
        },
      ];
      overviewSignals.innerHTML = signalCards
        .map((card) => '<article class="signal-card"><div class="label">' + card.label + '</div><div class="value">' + card.value + '</div><div class="hint">' + card.hint + '</div></article>')
        .join('');
    }
    function renderInsightRail(payload, worklist) {
      const rail = document.getElementById('insightRail');
      const sources = payload?.sources || [];
      const items = worklist?.items || [];
      const failingSource = sources.find((source) => !source?.ok);
      const busiestSource = [...sources].sort((left, right) => Number(right?.count || 0) - Number(left?.count || 0))[0];
      const mostUrgent = [...items].sort((left, right) => (right?.oldestPendingAgeHours || 0) - (left?.oldestPendingAgeHours || 0))[0];
      const insights = [
        failingSource
          ? {
              title: 'Fonte com atencao',
              description: failingSource.label + ' retornou falha e pode impactar a leitura operacional desta rota.',
              level: 'critical',
            }
          : {
              title: 'Integracoes estaveis',
              description: 'As fontes carregadas nesta rota responderam sem falhas no ultimo refresh.',
              level: 'normal',
            },
        busiestSource
          ? {
              title: 'Maior volume atual',
              description: busiestSource.label + ' concentra ' + Number(busiestSource.count || 0) + ' registro(s) carregados nesta visao.',
              level: 'attention',
            }
          : null,
        mostUrgent
          ? {
              title: 'Pendencia mais antiga',
              description: mostUrgent.label + ' acumula ' + (mostUrgent.oldestPendingAgeHours || 0) + 'h de espera na rota ' + mostUrgent.routeTitle + '.',
              level: (mostUrgent.oldestPendingAgeHours || 0) >= 24 ? 'critical' : 'attention',
            }
          : null,
      ].filter(Boolean);
      rail.innerHTML = insights
        .map((insight) => '<article class="insight-card ' + insight.level + '"><h3>' + insight.title + '</h3><p>' + insight.description + '</p></article>')
        .join('');
    }
    function getTelemetryMetrics(actionId) {
      const telemetry = loadTelemetry()[window.location.pathname];
      const actionMetrics = telemetry?.actions?.[actionId];
      if (!actionMetrics) {
        return { successCount: 0, errorCount: 0, lastOutcome: null, lastUsedAt: null, totalCount: 0, errorRate: 0 };
      }
      const totalCount = actionMetrics.successCount + actionMetrics.errorCount;
      return {
        ...actionMetrics,
        totalCount,
        errorRate: totalCount > 0 ? actionMetrics.errorCount / totalCount : 0,
      };
    }
    function buildActionField(field, payload) {
      const drafts = loadDrafts();
      const draftValue = drafts?.__currentActionId ? drafts[drafts.__currentActionId]?.[field.name] : undefined;
      const required = field.required ? 'required' : '';
      const placeholder = field.placeholder ? 'placeholder="' + field.placeholder.replace(/"/g, '&quot;') + '"' : '';
      if (field.optionsSource) {
        const source = field.optionsSource;
        const records = getRecordsBySource(payload, source.sourcePath);
        const valueField = source.valueField || 'id';
        const labelField = source.labelField || 'id';
        const statusField = source.statusField || 'status';
        const eligibleRecords = source.allowedStatuses?.length
          ? records.filter((record) => source.allowedStatuses.includes(String(record?.[statusField] ?? '')))
          : records;
        const options = eligibleRecords.map((record) => {
          const value = String(record?.[valueField] ?? '');
          const label = String(record?.[labelField] ?? value);
          const status = record?.[statusField] ? ' [' + humanizeToken(String(record?.[statusField])) + ']' : '';
          return '<option value="' + escapeHtml(value) + '">' + escapeHtml(label + status) + '</option>';
        }).join('');
        return '<label>' + field.label + '<select name="' + field.name + '" ' + required + '><option value="">' + escapeHtml(source.emptyLabel || 'Selecione') + '</option>' + options + '</select></label>';
      }
      if (field.type === 'textarea') {
        return '<label>' + field.label + '<textarea name="' + field.name + '" ' + required + ' ' + placeholder + '>' + (draftValue ? escapeHtml(String(draftValue)) : '') + '</textarea></label>';
      }
      if (field.type === 'select') {
        const options = (field.options || []).map((option) => '<option value="' + option.value + '">' + option.label + '</option>').join('');
        return '<label>' + field.label + '<select name="' + field.name + '" ' + required + '>' + options + '</select></label>';
      }
      const type = field.type || 'text';
      return '<label>' + field.label + '<input name="' + field.name + '" type="' + type + '" ' + required + ' ' + placeholder + ' value="' + (draftValue ? escapeHtml(String(draftValue)) : '') + '" /></label>';
    }
    async function submitAction(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const action = routeActions.find((item) => item.id === form.dataset.actionId);
      if (!action) return;
      const selectedRecord = lastPayload ? getSelectedRecord(action, form, lastPayload)?.record : null;
      const payload = {};
      const routeParams = {};
      const formData = new FormData(form);
      for (const [key, value] of formData.entries()) {
        if (typeof value === 'string' && value.trim()) {
          const trimmed = value.trim();
          payload[key] = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(trimmed)
            ? new Date(trimmed).toISOString()
            : trimmed;
        }
      }
      let actionPath = action.path;
      actionPath = actionPath.replace(/\\{([a-zA-Z0-9_]+)\\}/g, (_, key) => {
        const value = payload[key];
        if (typeof value !== 'string' || !value) {
          throw new Error('Campo obrigatorio para rota: ' + key);
        }
        routeParams[key] = value;
        delete payload[key];
        return encodeURIComponent(value);
      });
      const resultNode = form.parentElement.querySelector('.action-result');
      resultNode.className = 'action-result';
      resultNode.textContent = 'Enviando...';
      try {
        const response = await fetch('/portal-action', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            path: actionPath,
            method: action.method || 'POST',
            body: payload,
            includeActorUserId: action.includeActorUserId === true,
            actorFieldName: action.actorFieldName,
          }),
        });
        const payloadResponse = await response.json();
        if (!response.ok) {
          trackActionMetric(action.id, 'error');
          throw new Error(payloadResponse?.message || payloadResponse?.error || ('Falha HTTP ' + response.status));
        }
        trackActionMetric(action.id, 'success');
        lastActionFeedback = {
          actionId: action.id,
          label: action.label,
          sourcePath: inferActionSourcePath(action.path),
          targetId: payloadResponse?.id || routeParams.id || routeParams.dispatchId || payload.id || payload.dispatchId || payload.tripId || null,
          previousStatus: selectedRecord ? (getByPath(selectedRecord, 'status') || getByPath(selectedRecord, 'settlementStatus') || null) : null,
          message: action.successMessage || 'Acao concluida com sucesso.',
          responsePreview: payloadResponse && typeof payloadResponse === 'object'
            ? {
                id: payloadResponse.id ?? null,
                status: payloadResponse.status ?? payloadResponse.settlementStatus ?? null,
                routeCode: payloadResponse.routeCode ?? null,
          }
            : null,
          completedAt: new Date().toISOString(),
        };
        saveSelectedTimelineContext(lastActionFeedback);
        resultNode.className = 'action-result ok';
        resultNode.textContent = action.successMessage || 'Acao concluida com sucesso.';
        clearDraft(action.id);
        await refresh();
      } catch (error) {
        resultNode.className = 'action-result error';
        resultNode.textContent = String(error);
      }
    }
    function renderActions(payload) {
      const container = document.getElementById('actionPanel');
      container.innerHTML = '';
      const evaluatedActions = routeActions
        .map((action) => ({
          action,
          availability: evaluateActionAvailability(action, payload),
          telemetry: getTelemetryMetrics(action.id),
        }))
        .filter((item) => !item.availability.hidden)
        .sort((left, right) => {
          const leftScore =
            (left.availability.enabled ? 0 : 10) +
            ((left.action.priority || 'secondary') === 'primary' ? 0 : 5) -
            Math.min(left.telemetry.totalCount, 5);
          const rightScore =
            (right.availability.enabled ? 0 : 10) +
            ((right.action.priority || 'secondary') === 'primary' ? 0 : 5) -
            Math.min(right.telemetry.totalCount, 5);
          return leftScore - rightScore || right.telemetry.totalCount - left.telemetry.totalCount || left.action.label.localeCompare(right.action.label);
        });
      const preferredActionId = getPreferredActionId(evaluatedActions);

      const groups = new Map();
      for (const item of evaluatedActions) {
        const groupKey = item.action.group || (item.action.priority === 'primary' ? 'Pendencias Operacionais' : 'Acoes Complementares');
        if (!groups.has(groupKey)) {
          groups.set(groupKey, []);
        }
        groups.get(groupKey).push(item);
      }

      for (const [groupKey, actions] of groups.entries()) {
        const section = document.createElement('section');
        section.className = 'action-section';
        const collapsed = isSectionCollapsed(groupKey);
        section.innerHTML = '<div class="section-header"><div><h3>' + groupKey + '</h3><p>' + summarizeActions(actions) + '</p></div><button type="button" class="secondary" data-toggle-group="' + escapeHtml(groupKey) + '">' + (collapsed ? 'Expandir' : 'Recolher') + '</button></div><div class="action-grid"' + (collapsed ? ' style="display:none"' : '') + '></div>';
        const grid = section.querySelector('.action-grid');
        const toggleButton = section.querySelector('[data-toggle-group]');
        toggleButton.addEventListener('click', () => {
          toggleSection(groupKey);
          renderActions(lastPayload);
        });

        for (const item of actions) {
          const action = item.action;
          const availability = item.availability;
          const telemetry = item.telemetry;
          const card = document.createElement('article');
          card.className = 'action-card ' + (action.priority || 'secondary');
          if (action.id === preferredActionId) {
            card.classList.add('autofocus');
          }
          if (telemetry.errorRate >= 0.5 && telemetry.totalCount >= 2) {
            card.classList.add('error-hotspot');
          }
          if (!availability.enabled) {
            card.classList.add('disabled');
          }
          const drafts = loadDrafts();
          drafts.__currentActionId = action.id;
          const fields = action.fields.map((field) => buildActionField(field, payload)).join('');
          const priorityLabel = (action.priority || 'secondary') === 'primary' ? 'Prioridade alta' : 'Complementar';
          const telemetryHint = telemetry.totalCount > 0
            ? '<p class="action-helper">Uso local: ' + telemetry.successCount + ' sucesso(s), ' + telemetry.errorCount + ' erro(s).</p>'
            : '';
          card.innerHTML = '<span class="priority-badge ' + (action.priority || 'secondary') + '">' + priorityLabel + '</span><h3>' + action.label + '</h3><p class="action-helper">' + availability.message + '</p>' + telemetryHint + '<form data-action-id="' + action.id + '">' + fields + '<div class="action-details" style="display:none"></div><button type="submit"' + (availability.enabled ? '' : ' disabled') + '>' + action.label + '</button></form><div class="action-result"></div>';
          const form = card.querySelector('form');
          const detailsNode = form.querySelector('.action-details');
          form.addEventListener('submit', submitAction);
          applyAutoFill(action, form, payload);
          const actionDraft = loadDrafts()[action.id] || {};
          for (const field of action.fields) {
            const input = form.querySelector('[name="' + field.name + '"]');
            if (input && actionDraft[field.name] !== undefined && !String(input.value || '').trim()) {
              input.value = String(actionDraft[field.name]);
            }
          }
          const detailsMarkup = buildActionDetails(action, form, payload);
          if (detailsMarkup) {
            detailsNode.outerHTML = detailsMarkup;
          }
          for (const field of action.fields) {
            const input = form.querySelector('[name="' + field.name + '"]');
            if (input) {
              input.addEventListener('change', () => {
                saveRoutePreferences({ pinnedActionId: action.id });
                const values = {};
                for (const currentField of action.fields) {
                  const currentInput = form.querySelector('[name="' + currentField.name + '"]');
                  if (currentInput && String(currentInput.value || '').trim()) {
                    values[currentField.name] = String(currentInput.value);
                  }
                }
                saveDraft(action.id, values);
                applyAutoFill(action, form, lastPayload);
                renderActions(lastPayload);
              });
              input.addEventListener('input', () => {
                saveRoutePreferences({ pinnedActionId: action.id });
                const values = {};
                for (const currentField of action.fields) {
                  const currentInput = form.querySelector('[name="' + currentField.name + '"]');
                  if (currentInput && String(currentInput.value || '').trim()) {
                    values[currentField.name] = String(currentInput.value);
                  }
                }
                saveDraft(action.id, values);
                applyAutoFill(action, form, lastPayload);
                renderActions(lastPayload);
              });
            }
          }
          grid.appendChild(card);
        }

        container.appendChild(section);
      }

      if (preferredActionId) {
        const hasOpened = loadRoutePreferences().autoOpenedActionId === preferredActionId;
        if (!hasOpened) {
          const preferredForm = container.querySelector('form[data-action-id="' + preferredActionId + '"]');
          if (preferredForm) {
            saveRoutePreferences({ autoOpenedActionId: preferredActionId });
            preferredForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }
    }
    function getSourceByPath(payload, sourcePath) {
      return (payload?.sources || []).find((source) => source?.path === sourcePath) || null;
    }
    function buildContextualStats(payload, worklist) {
      const sources = payload?.sources || [];
      const operations = getSourceByPath(payload, 'reports/operations')?.preview;
      const financial = getSourceByPath(payload, 'reports/financial')?.preview;
      const compliance = getSourceByPath(payload, 'reports/compliance')?.preview;
      const master = getSourceByPath(payload, 'reports/master')?.preview;
      const executive = getSourceByPath(payload, 'reports/executive')?.preview;
      const telemetry = getSourceByPath(payload, 'portal-telemetry/network')?.preview;
      const items = worklist?.items || [];

      const contextualStats = [];

      if (executive?.orders?.total !== undefined) {
        contextualStats.push({ name: 'Pedidos no recorte', value: executive.orders.total });
      }
      if (operations?.dispatches?.byStatus) {
        contextualStats.push({ name: 'Expedicoes acompanhadas', value: sumObjectValues(operations.dispatches.byStatus) });
      }
      if (operations?.trips?.byStatus) {
        contextualStats.push({ name: 'Viagens monitoradas', value: sumObjectValues(operations.trips.byStatus) });
      }
      if (operations?.receipts?.byStatus) {
        contextualStats.push({ name: 'Recebimentos no periodo', value: sumObjectValues(operations.receipts.byStatus) });
      }
      if (financial?.settlements?.pendingCount !== undefined) {
        contextualStats.push({ name: 'Settlements pendentes', value: financial.settlements.pendingCount });
      }
      if (financial?.commissions?.pendingCount !== undefined) {
        contextualStats.push({ name: 'Comissoes pendentes', value: financial.commissions.pendingCount });
      }
      if (compliance?.divergences?.agedOpenCount !== undefined) {
        contextualStats.push({ name: 'Divergencias antigas', value: compliance.divergences.agedOpenCount });
      }
      if (compliance?.approvals?.byStatus) {
        contextualStats.push({ name: 'Aprovacoes no recorte', value: sumObjectValues(compliance.approvals.byStatus) });
      }
      if (master?.events?.byStatus) {
        contextualStats.push({ name: 'Eventos master', value: sumObjectValues(master.events.byStatus) });
      }
      if (telemetry?.alerts && Array.isArray(telemetry.alerts)) {
        contextualStats.push({ name: 'Alertas de portal', value: telemetry.alerts.length });
      }
      if (items.length) {
        contextualStats.push({ name: 'Pendencias acionaveis', value: items.reduce((sum, item) => sum + Number(item?.eligibleCount || 0), 0) });
      }

      if (contextualStats.length) {
        return contextualStats.slice(0, 6);
      }

      return sources.map((source) => ({
        name: source.label,
        value: source.count ?? 0,
      }));
    }
    function renderStats(payload, worklist) {
      const container = document.getElementById('stats');
      container.innerHTML = '';
      for (const source of buildContextualStats(payload, worklist)) {
        const card = document.createElement('div');
        card.className = 'stat';
        card.innerHTML = '<div class="name">' + source.name + '</div><div class="value">' + (source.value ?? 0) + '</div>';
        container.appendChild(card);
      }
      document.getElementById('requestCount').innerText = String(payload.runtime.requestCount);
    }
    function renderSources(payload) {
      const container = document.getElementById('sources');
      container.innerHTML = '';
      const layout = getRouteLayout();
      const sectionIntro = document.createElement('section');
      sectionIntro.className = 'section-copy';
      sectionIntro.innerHTML =
        '<h3>' + escapeHtml(layout.sourceTitle || 'Visoes de apoio') + '</h3>' +
        '<p>' + escapeHtml(layout.sourceDescription || 'Leituras operacionais e fontes de apoio para decisao e execucao nesta rota.') + '</p>';
      container.appendChild(sectionIntro);
      for (const source of payload.sources) {
        const card = document.createElement('article');
        card.className = 'source-card';
        const preview = JSON.stringify(source.preview ?? { error: source.error ?? null }, null, 2);
        const quickLinks = [];
        let executiveAlertsMarkup = '';
        let recordSummaryMarkup = '';
        let reportSummaryMarkup = '';
        if (Array.isArray(source.records)) {
          recordSummaryMarkup = buildOperationalRecordCards(source);
          if (source.path === 'portal-telemetry/network') {
            const allAlerts = Array.isArray(source.preview?.alerts) ? source.preview.alerts : [];
            const alertFilterMode = getAlertFilterMode();
            const alertSortMode = getAlertSortMode();
            const alerts = allAlerts.filter((alert) => {
              const status = alert?.resolution?.status || 'OPEN';
              if (alertFilterMode === 'all') {
                return true;
              }
              if (alertFilterMode === 'monitoring') {
                return status === 'MONITORING';
              }
              if (alertFilterMode === 'resolved') {
                return status === 'RESOLVED';
              }
              return status === 'OPEN';
            }).sort((left, right) => {
              if (alertSortMode === 'recent') {
                const leftDate = Date.parse(left?.resolution?.updatedAt || '') || 0;
                const rightDate = Date.parse(right?.resolution?.updatedAt || '') || 0;
                return rightDate - leftDate;
              }
              if (alertSortMode === 'portal') {
                return String(left?.title || '').localeCompare(String(right?.title || ''));
              }
              const severityScore = (level) => {
                if (level === 'critical') return 0;
                if (level === 'attention') return 1;
                return 2;
              };
              return severityScore(left?.level) - severityScore(right?.level) || String(left?.title || '').localeCompare(String(right?.title || ''));
            });
            if (alerts.length) {
              const toolbar =
                '<div class="alert-toolbar">' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'open' ? 'active' : '') + '" data-alert-filter="open">Abertos</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'monitoring' ? 'active' : '') + '" data-alert-filter="monitoring">Em acompanhamento</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'resolved' ? 'active' : '') + '" data-alert-filter="resolved">Resolvidos</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'all' ? 'active' : '') + '" data-alert-filter="all">Todos</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'severity' ? 'active' : '') + '" data-alert-sort="severity">Criticidade</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'recent' ? 'active' : '') + '" data-alert-sort="recent">Mais recentes</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'portal' ? 'active' : '') + '" data-alert-sort="portal">Portal</button>' +
                '</div>';
              executiveAlertsMarkup =
                toolbar +
                '<div class="alert-list">' +
                alerts
                  .slice(0, 4)
                  .map((alert) => {
                    const history = Array.isArray(alert.resolution?.history) ? alert.resolution.history.slice(-3).reverse() : [];
                    const links = [
                      alert.portalUrl ? '<a href="' + escapeHtml(alert.portalUrl) + '" target="_blank" rel="noreferrer">Abrir portal</a>' : '',
                      alert.routeUrl ? '<a href="' + escapeHtml(alert.routeUrl) + '" target="_blank" rel="noreferrer">Abrir rota critica</a>' : '',
                      '<a href="#" data-alert-status="MONITORING" data-alert-id="' + escapeHtml(String(alert.id || '')) + '">Em acompanhamento</a>',
                      '<a href="#" data-alert-status="RESOLVED" data-alert-id="' + escapeHtml(String(alert.id || '')) + '">Resolvido</a>',
                    ].filter(Boolean).join('');
                    const resolution = alert.resolution
                      ? '<div class="alert-status">Status: ' + escapeHtml(String(alert.resolution.status || 'n/d')) + ' | atualizado em ' + escapeHtml(String(alert.resolution.updatedAt || 'n/d')) + (alert.resolution.updatedBy ? ' por ' + escapeHtml(String(alert.resolution.updatedBy)) : '') + '</div>'
                      : '';
                    const comment = '<textarea class="alert-comment" data-alert-comment="' + escapeHtml(String(alert.id || '')) + '" placeholder="Registrar comentario de tratamento...">' + escapeHtml(String(alert.resolution?.comment || '')) + '</textarea>';
                    const historyMarkup = history.length
                      ? '<div class="alert-history">' +
                        history
                          .map((entry) => '<div><strong>' + escapeHtml(String(entry.status || 'n/d')) + '</strong> em ' + escapeHtml(String(entry.updatedAt || 'n/d')) + (entry.updatedBy ? ' por ' + escapeHtml(String(entry.updatedBy)) : '') + (entry.comment ? '<br />' + escapeHtml(String(entry.comment)) : '') + '</div>')
                          .join('') +
                        '</div>'
                      : '';
                    return '<div class="alert-card ' + alert.level + '"><strong>' + escapeHtml(alert.title) + '</strong><p>' + escapeHtml(alert.description) + '</p>' + resolution + comment + historyMarkup + (links ? '<div class="alert-links">' + links + '</div>' : '') + '</div>';
                  })
                  .join('') +
                '</div>';
            } else if (allAlerts.length) {
              const alertFilterMode = getAlertFilterMode();
              const alertSortMode = getAlertSortMode();
              executiveAlertsMarkup =
                '<div class="alert-toolbar">' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'open' ? 'active' : '') + '" data-alert-filter="open">Abertos</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'monitoring' ? 'active' : '') + '" data-alert-filter="monitoring">Em acompanhamento</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'resolved' ? 'active' : '') + '" data-alert-filter="resolved">Resolvidos</button>' +
                '<button type="button" class="secondary ' + (alertFilterMode === 'all' ? 'active' : '') + '" data-alert-filter="all">Todos</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'severity' ? 'active' : '') + '" data-alert-sort="severity">Criticidade</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'recent' ? 'active' : '') + '" data-alert-sort="recent">Mais recentes</button>' +
                '<button type="button" class="secondary ' + (alertSortMode === 'portal' ? 'active' : '') + '" data-alert-sort="portal">Portal</button>' +
                '</div><p style="margin:0 0 10px 0;font-size:12px;color:#5d6b73;">Nenhum alerta encontrado para o filtro atual.</p>';
            }
          }
          for (const record of source.records.slice(0, 3)) {
            for (const action of routeActions) {
              for (const target of resolveActionTargetsForSource(action, source.path)) {
                const recordValue = getByPath(record, target.valueField);
                if (!recordValue) continue;
                quickLinks.push('<button type="button" class="secondary record-link" data-action-id="' + action.id + '" data-field-name="' + target.fieldName + '" data-value="' + escapeHtml(String(recordValue)) + '">Usar ' + escapeHtml(resolveRecordLabel(record)) + ' em ' + escapeHtml(action.label) + '</button>');
              }
            }
          }
        }
        reportSummaryMarkup = buildReportSummaryCards(source);
        const telemetryNetworkSummary = source.path === 'portal-telemetry/network' && Array.isArray(source.records)
          ? '<div class="source-meta"><span><strong>' + source.records.length + '</strong> portal(is) monitorado(s)</span><span class="chip warn">Comparativo de rede</span></div>'
          : '';
        card.innerHTML =
          '<h3>' + source.label + '</h3>' +
          '<div class="source-meta"><span>' + source.path + '</span><span class="chip ' + (source.ok ? 'ok' : 'error') + '">' + (source.ok ? 'OK' : 'Falha') + (source.status ? ' ' + source.status : '') + '</span></div>' +
          telemetryNetworkSummary +
          executiveAlertsMarkup +
          reportSummaryMarkup +
          recordSummaryMarkup +
          (quickLinks.length ? '<div class="record-links">' + quickLinks.join('') + '</div>' : '') +
          '<details class="raw-json-panel"><summary>Ver dados tecnicos desta fonte</summary><pre>' + escapeHtml(preview) + '</pre></details>';
        for (const button of card.querySelectorAll('.record-link')) {
          button.addEventListener('click', () => {
            prefillActionFromRecord(button.dataset.actionId, button.dataset.fieldName, button.dataset.value);
          });
        }
        for (const recordCard of card.querySelectorAll('.source-record-card')) {
          recordCard.addEventListener('click', () => {
            const recordIds = String(recordCard.getAttribute('data-record-ids') || '')
              .split('|')
              .map((value) => value.trim())
              .filter(Boolean);
            if (!recordIds.length) return;
            saveSelectedTimelineContext({
              targetId: recordIds[0],
              sourcePath: String(recordCard.getAttribute('data-source-path') || source.path),
              label: recordIds[0],
              previousStatus: null,
              completedAt: new Date().toISOString(),
            });
            renderSources(lastPayload || payload);
            renderTimeline(lastPayload || payload);
            renderDetailPanel(lastPayload || payload);
          });
        }
        for (const link of card.querySelectorAll('[data-alert-status]')) {
          link.addEventListener('click', async (event) => {
            event.preventDefault();
            const alertId = link.dataset.alertId;
            const status = link.dataset.alertStatus;
            if (!alertId || !status) return;
            const comment = card.querySelector('[data-alert-comment="' + alertId + '"]')?.value ?? '';
            try {
              await updateAlertResolution(alertId, status, comment);
              await refresh();
            } catch (error) {
              console.error(error);
            }
          });
        }
        for (const button of card.querySelectorAll('[data-alert-filter]')) {
          button.addEventListener('click', async () => {
            setAlertFilterMode(button.dataset.alertFilter || 'open');
            await refresh();
          });
        }
        for (const button of card.querySelectorAll('[data-alert-sort]')) {
          button.addEventListener('click', async () => {
            setAlertSortMode(button.dataset.alertSort || 'severity');
            await refresh();
          });
        }
        container.appendChild(card);
      }
    }
    function renderJson(payload, compact) {
      document.getElementById('jsonOutput').textContent = compact ? JSON.stringify(payload) : JSON.stringify(payload, null, 2);
    }
    let compact = false;
    let lastPayload = null;
    selectedTimelineContext = loadSelectedTimelineContext();
    async function refresh() {
      try {
        const [payload, worklist] = await Promise.all([fetchPortalData(), fetchPortalWorklist()]);
        lastPayload = payload;
        let serverTelemetry = null;
        try {
          await syncTelemetry();
          serverTelemetry = await fetchServerTelemetry();
        } catch (error) {
          console.warn(error);
        }
        renderOverview(payload, worklist);
        renderInsightRail(payload, worklist);
        renderTelemetry(loadTelemetry(), serverTelemetry);
        renderActionFeedback();
        renderDetailPanel(payload);
        renderTimeline(payload);
        renderWorklist(worklist);
        renderActions(payload);
        renderStats(payload, worklist);
        renderSources(payload);
        renderJson(payload, compact);
      } catch (error) {
        document.getElementById('jsonOutput').textContent = String(error);
      }
    }
    document.getElementById('refreshBtn').addEventListener('click', refresh);
    document.getElementById('openRawBtn').addEventListener('click', () => {
      compact = !compact;
      const jsonPanel = document.getElementById('jsonPanel');
      const openRawBtn = document.getElementById('openRawBtn');
      if (jsonPanel) {
        jsonPanel.open = !jsonPanel.open;
      }
      if (openRawBtn) {
        openRawBtn.textContent = (jsonPanel && jsonPanel.open) ? 'Ocultar dados tecnicos' : 'Mostrar dados tecnicos';
      }
      if (lastPayload) renderJson(lastPayload, compact);
    });
    document.getElementById('filtersForm').addEventListener('submit', (event) => { event.preventDefault(); refresh(); });
    for (const key of ['organizationId','franchiseId','territoryId','startDate','endDate']) {
      document.getElementById(key).addEventListener('change', refresh);
    }
    renderActions(null);
    refresh();
  </script>
</body>
</html>`;
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readLoginBody(
  request: IncomingMessage,
): Promise<{ email?: string; password?: string; next?: string }> {
  const body = await readBody(request);
  const contentType = request.headers['content-type'] ?? '';
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(body) as { email?: string; password?: string; next?: string };
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(body);
  return {
    email: params.get('email') ?? undefined,
    password: params.get('password') ?? undefined,
    next: params.get('next') ?? undefined,
  };
}

async function authenticatePortalUser(apiBaseUrl: string, email: string, password: string): Promise<PortalLoginResult> {
  const response = await fetch(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { message: text };
  }
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'message' in payload
      ? String((payload as { message?: unknown }).message)
      : 'Nao foi possivel autenticar este usuario.';
    throw new Error(message);
  }
  return payload as PortalLoginResult;
}

async function proxyApiRequest(
  request: IncomingMessage,
  response: ServerResponse,
  apiBaseUrl: string,
  session: PortalSession | null,
): Promise<void> {
  const incomingUrl = new URL(request.url ?? '/api', 'http://localhost');
  const proxiedPath = incomingUrl.pathname.replace(/^\/api\/?/, '');
  const targetUrl = `${apiBaseUrl}/${proxiedPath}${incomingUrl.search}`;
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(request.headers)) {
    const normalizedKey = key.toLowerCase();
    if (typeof value === 'string' && normalizedKey !== 'host' && normalizedKey !== 'cookie') {
      headers[key] = value;
    }
  }
  const hasBody = !['GET', 'HEAD'].includes((request.method ?? 'GET').toUpperCase());
  const body = hasBody ? await readBody(request) : undefined;
  const proxied = await fetch(targetUrl, {
    method: request.method ?? 'GET',
    headers: withAuth(headers, session),
    body,
  });
  response.statusCode = proxied.status;
  proxied.headers.forEach((value, key) => {
    if (key.toLowerCase() !== 'transfer-encoding') {
      response.setHeader(key, value);
    }
  });
  response.end(await proxied.text());
}

async function handlePortalAction(
  request: IncomingMessage,
  response: ServerResponse,
  apiBaseUrl: string,
  session: PortalSession | null,
): Promise<void> {
  const rawBody = await readBody(request);
  let payload: {
    path?: string;
    method?: 'POST' | 'PATCH';
    body?: Record<string, unknown>;
    includeActorUserId?: boolean;
    actorFieldName?: string;
  } = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    sendJson(response, 400, { error: 'Payload invalido.' });
    return;
  }

  if (!payload.path || !payload.path.startsWith('/')) {
    sendJson(response, 400, { error: 'path invalido para acao.' });
    return;
  }

  const body = { ...(payload.body ?? {}) } as Record<string, unknown>;
  if (payload.includeActorUserId && session?.user?.id) {
    const actorFieldName = payload.actorFieldName?.trim() || 'actorUserId';
    if (body[actorFieldName] === undefined) {
      body[actorFieldName] = session.user.id;
    }
  }

  const proxied = await fetch(`${apiBaseUrl}${payload.path}`, {
    method: payload.method ?? 'POST',
    headers: withAuth({ 'content-type': 'application/json' }, session),
    body: JSON.stringify(body),
  });
  const text = await proxied.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { message: text };
  }
  sendJson(response, proxied.status, parsed);
}

async function loadPortalData(
  options: PortalServerOptions,
  apiBaseUrl: string,
  dataSources: PortalDataSource[],
  filters: PortalFilterState,
  session: PortalSession | null,
): Promise<{
  generatedAt: string;
  sources: Array<{
    label: string;
    path: string;
    ok: boolean;
    count: number;
    status?: number;
    preview?: unknown;
    records?: Array<Record<string, unknown>>;
    error?: string;
  }>;
}> {
  const results = await Promise.all(
    dataSources.map(async (source) => {
      if (source.path === 'portal-telemetry/network') {
        const data = loadNetworkTelemetrySummary(options.manifest.app);
        const resolutions = loadAlertResolutionStore(options.manifest.app);
        const alerts = buildTelemetryExecutiveAlerts(data, resolutions.items);
        return {
          label: source.label,
          path: source.path,
          ok: true,
          count: data.length,
          status: 200,
          preview: normalizePreview({ records: data, alerts }),
          records: normalizeRecords(data),
          alerts,
          error: undefined,
        };
      }
      const targetUrl = new URL(`${apiBaseUrl}/${source.path.replace(/^\//, '')}`);
      if (source.allowFilters !== false) {
        for (const [key, value] of Object.entries(filters)) {
          if (value) {
            targetUrl.searchParams.set(key, value);
          }
        }
      }
      try {
        const response = await fetch(targetUrl.toString(), {
          method: source.method ?? 'GET',
          headers: withAuth({ 'content-type': 'application/json' }, session),
          body: source.body ? JSON.stringify(source.body) : undefined,
        });
        const text = await response.text();
        let data: unknown = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = { raw: text };
        }
        const count = Array.isArray(data)
          ? data.length
          : data && typeof data === 'object'
            ? Object.keys(data as Record<string, unknown>).length
            : data == null
              ? 0
              : 1;
        return {
          label: source.label,
          path: source.path,
          ok: response.ok,
          count,
          status: response.status,
          preview: normalizePreview(data),
          records: normalizeRecords(data),
          error: response.ok ? undefined : `HTTP ${response.status}`,
        };
      } catch (error) {
        return {
          label: source.label,
          path: source.path,
          ok: false,
          count: 0,
          error: error instanceof Error ? error.message : 'unknown error',
        };
      }
    }),
  );

  return {
    generatedAt: new Date().toISOString(),
    sources: results,
  };
}

function resolveWorklistSources(options: PortalServerOptions): PortalDataSource[] {
  const sourcePaths = new Set<string>();

  for (const view of options.routeViews ?? []) {
    if (!view.actions?.length) {
      continue;
    }

    for (const path of view.dataSourcePaths ?? []) {
      sourcePaths.add(path);
    }

    for (const action of view.actions) {
      if (action.availability?.sourcePath) {
        sourcePaths.add(action.availability.sourcePath);
      }
      for (const field of action.fields) {
        if (field.optionsSource?.sourcePath) {
          sourcePaths.add(field.optionsSource.sourcePath);
        }
      }
    }
  }

  return options.dataSources.filter((source) => sourcePaths.has(source.path));
}

async function loadPortalWorklist(
  options: PortalServerOptions,
  apiBaseUrl: string,
  filters: PortalFilterState,
  session: PortalSession | null,
): Promise<{ generatedAt: string; items: PortalWorklistItem[] }> {
  const portalData = await loadPortalData(options, apiBaseUrl, resolveWorklistSources(options), filters, session);
  const sourceRecords = new Map<string, Array<Record<string, unknown>>>();
  for (const source of portalData.sources) {
    sourceRecords.set(source.path, source.records ?? []);
  }

  const items: PortalWorklistItem[] = [];
  for (const view of options.routeViews ?? []) {
    for (const action of view.actions ?? []) {
      const summary = collectActionSourceRecords(action, sourceRecords);
      items.push({
        route: view.route,
        routeTitle: view.title,
        group: action.group ?? (action.priority === 'primary' ? 'Pendencias Operacionais' : 'Acoes Complementares'),
        label: action.label,
        priority: action.priority ?? 'secondary',
        eligibleCount: summary.eligibleCount,
        sourcePath: summary.sourcePath,
        oldestPendingAt: summary.oldestPendingAt,
        oldestPendingAgeHours: summary.oldestPendingAgeHours,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    items: items
      .filter((item) => item.eligibleCount > 0)
      .sort((left, right) => {
        const leftScore = (left.priority === 'primary' ? 0 : 10) - left.eligibleCount;
        const rightScore = (right.priority === 'primary' ? 0 : 10) - right.eligibleCount;
        return leftScore - rightScore || left.route.localeCompare(right.route) || left.label.localeCompare(right.label);
      }),
  };
}

function resolveDataSourcesForRoute(options: PortalServerOptions, routePath?: string | null): PortalDataSource[] {
  if (!routePath) {
    return options.dataSources;
  }
  const view = options.routeViews?.find((entry) => entry.route === routePath);
  if (!view?.dataSourcePaths?.length) {
    return options.dataSources;
  }
  const allowed = new Set(view.dataSourcePaths);
  return options.dataSources.filter((source) => allowed.has(source.path));
}

async function handlePortalTelemetrySync(
  request: IncomingMessage,
  response: ServerResponse,
  store: PortalTelemetryStore,
): Promise<void> {
  const rawBody = await readBody(request);
  let payload: { sessionKey?: string; routes?: unknown } = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    sendJson(response, 400, { error: 'Payload invalido para telemetria.' });
    return;
  }

  const sessionKey = payload.sessionKey?.trim();
  if (!sessionKey) {
    sendJson(response, 400, { error: 'sessionKey obrigatorio para telemetria.' });
    return;
  }

  const snapshot = normalizeTelemetrySnapshot({
    routes: payload.routes,
    syncedAt: new Date().toISOString(),
  });
  if (!snapshot) {
    sendJson(response, 400, { error: 'routes invalido para telemetria.' });
    return;
  }

  store.snapshots[sessionKey] = snapshot;
  store.updatedAt = snapshot.syncedAt;
  persistTelemetryStore(store);
  sendJson(response, 200, {
    status: 'synced',
    app: store.app,
    updatedAt: store.updatedAt,
    summary: buildTelemetrySummary(store),
  });
}

async function handlePortalAlertResolution(
  request: IncomingMessage,
  response: ServerResponse,
  store: PortalAlertResolutionStore,
  session: PortalSession | null,
): Promise<void> {
  const rawBody = await readBody(request);
  let payload: { alertId?: string; status?: 'MONITORING' | 'RESOLVED'; comment?: string } = {};
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    sendJson(response, 400, { error: 'Payload invalido para tratamento de alerta.' });
    return;
  }

  const alertId = payload.alertId?.trim();
  if (!alertId || !payload.status || !['MONITORING', 'RESOLVED'].includes(payload.status)) {
    sendJson(response, 400, { error: 'alertId e status valido sao obrigatorios.' });
    return;
  }

  const comment = payload.comment?.trim() ? payload.comment.trim() : null;
  const updatedBy = session?.user?.email ?? session?.user?.fullName ?? null;
  const previous = store.items[alertId];
  const historyEntry: PortalAlertResolutionHistoryEntry = {
    status: payload.status,
    updatedAt: new Date().toISOString(),
    updatedBy,
    comment,
  };
  const resolution: PortalAlertResolution = {
    alertId,
    status: payload.status,
    updatedAt: historyEntry.updatedAt,
    updatedBy,
    comment,
    history: [...(previous?.history ?? []), historyEntry].slice(-10),
  };
  store.items[alertId] = resolution;
  store.updatedAt = resolution.updatedAt;
  persistAlertResolutionStore(store);
  sendJson(response, 200, {
    status: 'updated',
    app: store.app,
    resolution,
  });
}

export function createPortalServer(options: PortalServerOptions) {
  const apiBaseUrl = normalizeApiBaseUrl(options.apiBaseUrl);
  const telemetryStore = loadTelemetryStore(options.manifest.app);
  const alertResolutionStore = loadAlertResolutionStore(options.manifest.app);
  const runtime: PortalRuntimeStatus = {
    startedAt: new Date().toISOString(),
    requestCount: 0,
    apiBaseUrl,
  };

  const server = createServer(async (request, response) => {
    runtime.requestCount += 1;
    runtime.lastRequestAt = new Date().toISOString();

    const path = parsePath(request);
    const requestUrl = new URL(request.url ?? '/', 'http://localhost');
    const filters: PortalFilterState = {
      organizationId: requestUrl.searchParams.get('organizationId') ?? undefined,
      franchiseId: requestUrl.searchParams.get('franchiseId') ?? undefined,
      territoryId: requestUrl.searchParams.get('territoryId') ?? undefined,
      startDate: requestUrl.searchParams.get('startDate') ?? undefined,
      endDate: requestUrl.searchParams.get('endDate') ?? undefined,
    };
    const session = authEnabled(options) ? getSession(request, options) : null;

    if (path === '/healthz') {
      sendJson(response, 200, {
        status: 'ok',
        app: options.manifest.app,
        moduleGroup: options.moduleGroup,
        runtime,
        authEnabled: authEnabled(options),
      });
      return;
    }

    if (path === '/readyz') {
      try {
        const ping = await fetch(`${apiBaseUrl}/health/ready`);
        sendJson(response, ping.ok ? 200 : 503, {
          status: ping.ok ? 'ready' : 'degraded',
          upstreamStatus: ping.status,
          app: options.manifest.app,
          apiBaseUrl,
        });
      } catch (error) {
        sendJson(response, 503, {
          status: 'down',
          app: options.manifest.app,
          apiBaseUrl,
          error: error instanceof Error ? error.message : 'unknown error',
        });
      }
      return;
    }

    if (path === '/manifest') {
      sendJson(response, 200, options.manifest);
      return;
    }

    if (authEnabled(options) && path === '/logout') {
      response.setHeader('set-cookie', buildClearSessionCookie(options));
      redirect(response, '/login');
      return;
    }

    if (authEnabled(options) && path === '/login' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      if (session) {
        redirect(response, requestUrl.searchParams.get('next') ?? options.manifest.routes[0] ?? '/');
        return;
      }
      sendHtml(response, renderLoginHtml(options, requestUrl.searchParams.get('next') ?? options.manifest.routes[0] ?? '/'));
      return;
    }

    if (authEnabled(options) && path === '/login' && (request.method ?? 'GET').toUpperCase() === 'POST') {
      const loginBody = await readLoginBody(request);
      const email = loginBody.email?.trim();
      const password = loginBody.password ?? '';
      const nextPath = loginBody.next && loginBody.next.startsWith('/') ? loginBody.next : options.manifest.routes[0] ?? '/';
      if (!email || !password) {
        sendHtml(response, renderLoginHtml(options, nextPath, 'Informe e-mail e senha para continuar.'), 400);
        return;
      }
      try {
        const login = await authenticatePortalUser(apiBaseUrl, email, password);
        const loginSession: PortalSession = { accessToken: login.accessToken, user: login.user };
        if (!isAllowed(options, loginSession, nextPath)) {
          response.setHeader('set-cookie', buildClearSessionCookie(options));
          sendHtml(response, renderForbiddenHtml(options, loginSession, nextPath), 403);
          return;
        }
        response.setHeader('set-cookie', buildSessionCookie(loginSession, options));
        redirect(response, nextPath);
      } catch (error) {
        sendHtml(response, renderLoginHtml(options, nextPath, error instanceof Error ? error.message : 'Nao foi possivel autenticar este usuario.'), 401);
      }
      return;
    }

    if (authEnabled(options) && !session && !['/healthz', '/readyz', '/manifest'].includes(path)) {
      if (path === '/portal-data' || path.startsWith('/api')) {
        sendJson(response, 401, {
          status: 'unauthorized',
          app: options.manifest.app,
          path,
          hint: 'Autentique-se em /login para continuar.',
        });
        return;
      }
      redirect(response, `/login?next=${encodeURIComponent(path)}`);
      return;
    }

    if (
      authEnabled(options) &&
      session &&
      (path === '/portal-data' || path.startsWith('/api') || path === '/' || path === '/index' || options.manifest.routes.includes(path))
    ) {
      const targetPath = path === '/portal-data' ? requestUrl.searchParams.get('route') ?? '/' : path;
      if (!isAllowed(options, session, targetPath)) {
        if (path === '/portal-data' || path.startsWith('/api')) {
          sendJson(response, 403, {
            status: 'forbidden',
            app: options.manifest.app,
            path: targetPath,
            requiredRoles: requiredRolesForPath(options, targetPath),
            currentRole: session.user.role,
          });
          return;
        }
        sendHtml(response, renderForbiddenHtml(options, session, targetPath), 403);
        return;
      }
    }

    if (path === '/portal-data') {
      const routePath = requestUrl.searchParams.get('route');
      const portalData = await loadPortalData(
        options,
        apiBaseUrl,
        resolveDataSourcesForRoute(options, routePath),
        filters,
        session,
      );
      sendJson(response, 200, {
        ...portalData,
        manifest: options.manifest,
        runtime,
        activeRoute: routePath ?? '/',
        filters,
        user: session?.user ?? null,
      });
      return;
    }

    if (path === '/portal-telemetry' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      sendJson(response, 200, {
        app: options.manifest.app,
        updatedAt: telemetryStore.updatedAt,
        filePath: telemetryFilePath(options.manifest.app),
        summary: buildTelemetrySummary(telemetryStore),
      });
      return;
    }

    if (path === '/portal-telemetry/network' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      const records = loadNetworkTelemetrySummary(options.manifest.app);
      sendJson(response, 200, {
        app: options.manifest.app,
        generatedAt: new Date().toISOString(),
        records,
        alerts: buildTelemetryExecutiveAlerts(records, alertResolutionStore.items),
      });
      return;
    }

    if (path === '/portal-telemetry/sync' && (request.method ?? 'GET').toUpperCase() === 'POST') {
      await handlePortalTelemetrySync(request, response, telemetryStore);
      return;
    }

    if (path === '/portal-alerts/resolve' && (request.method ?? 'GET').toUpperCase() === 'POST') {
      await handlePortalAlertResolution(request, response, alertResolutionStore, session);
      return;
    }

    if (path === '/portal-alerts/export.json' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      const timestamp = new Date();
      const bundle = buildExecutiveAlertsExportBundle(options.manifest.app, alertResolutionStore.items, timestamp);
      createExecutiveAlertSnapshot(options.manifest.app, alertResolutionStore.items, timestamp);
      sendJson(response, 200, {
        ...bundle.jsonPayload,
      });
      return;
    }

    if (path === '/portal-alerts/export.csv' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      const timestamp = new Date();
      const bundle = buildExecutiveAlertsExportBundle(options.manifest.app, alertResolutionStore.items, timestamp);
      createExecutiveAlertSnapshot(options.manifest.app, alertResolutionStore.items, timestamp);
      response.statusCode = 200;
      response.setHeader('content-type', 'text/csv; charset=utf-8');
      response.setHeader('content-disposition', 'attachment; filename="portal-alerts.csv"');
      response.end(bundle.csvPayload);
      return;
    }

    if (path === '/portal-alerts/snapshot' && (request.method ?? 'GET').toUpperCase() === 'GET') {
      const timestamp = new Date();
      const snapshot = createExecutiveAlertSnapshot(options.manifest.app, alertResolutionStore.items, timestamp);
      sendJson(response, 200, {
        status: 'snapshot_created',
        app: options.manifest.app,
        generatedAt: snapshot.generatedAt,
        files: snapshot.files,
        summary: snapshot.summary,
      });
      return;
    }

    if (path === '/portal-worklist') {
      const worklist = await loadPortalWorklist(options, apiBaseUrl, filters, session);
      sendJson(response, 200, {
        ...worklist,
        app: options.manifest.app,
        user: session?.user ?? null,
      });
      return;
    }

    if (path === '/portal-action' && (request.method ?? 'GET').toUpperCase() === 'POST') {
      await handlePortalAction(request, response, apiBaseUrl, session);
      return;
    }

    if (path.startsWith('/api')) {
      await proxyApiRequest(request, response, apiBaseUrl, session);
      return;
    }

    const allowedRoutes = new Set(['/', '/index', ...options.manifest.routes]);
    if (allowedRoutes.has(path)) {
      sendHtml(response, renderHomeHtml(options, runtime, path, filters, session));
      return;
    }

    sendJson(response, 404, {
      status: 'not_found',
      app: options.manifest.app,
      path,
      hint: 'Use /, /login, /manifest, /portal-data, /portal-telemetry, /healthz ou /readyz.',
    });
  });

  if (options.autoSnapshots?.enabled) {
    const snapshotIntervalMs = Math.max(60_000, options.autoSnapshots.intervalMs ?? 3_600_000);
    const runSnapshot = () => {
      try {
        createExecutiveAlertSnapshot(options.manifest.app, alertResolutionStore.items, new Date());
      } catch (error) {
        console.error(`[portal] snapshot automation failed for ${options.manifest.app}:`, error);
      }
    };

    if (options.autoSnapshots.createOnStartup !== false) {
      const startupTimer = setTimeout(runSnapshot, 1_000);
      startupTimer.unref();
    }

    const interval = setInterval(runSnapshot, snapshotIntervalMs);
    interval.unref();
  }

  return server;
}
