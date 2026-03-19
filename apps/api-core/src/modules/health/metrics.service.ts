import { Injectable } from '@nestjs/common';

type RequestMetricEntry = {
  key: string;
  method: string;
  route: string;
  statusCode: number;
  count: number;
  totalDurationMs: number;
  maxDurationMs: number;
};

@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private readonly requests = new Map<string, RequestMetricEntry>();

  recordRequest(method: string, route: string, statusCode: number, durationMs: number): void {
    const normalizedMethod = method.toUpperCase();
    const normalizedRoute = route || '/';
    const key = `${normalizedMethod}:${normalizedRoute}:${statusCode}`;
    const current = this.requests.get(key) ?? {
      key,
      method: normalizedMethod,
      route: normalizedRoute,
      statusCode,
      count: 0,
      totalDurationMs: 0,
      maxDurationMs: 0,
    };
    current.count += 1;
    current.totalDurationMs += durationMs;
    current.maxDurationMs = Math.max(current.maxDurationMs, durationMs);
    this.requests.set(key, current);
  }

  snapshot(): {
    uptimeSeconds: number;
    requestsTotal: number;
    routes: Array<{
      method: string;
      route: string;
      statusCode: number;
      count: number;
      avgDurationMs: number;
      maxDurationMs: number;
    }>;
  } {
    const routes = Array.from(this.requests.values())
      .map((entry) => ({
        method: entry.method,
        route: entry.route,
        statusCode: entry.statusCode,
        count: entry.count,
        avgDurationMs: entry.count > 0 ? Math.round(entry.totalDurationMs / entry.count) : 0,
        maxDurationMs: entry.maxDurationMs,
      }))
      .sort((left, right) => right.count - left.count || left.route.localeCompare(right.route));

    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      requestsTotal: routes.reduce((sum, entry) => sum + entry.count, 0),
      routes,
    };
  }

  renderPrometheus(): string {
    const snapshot = this.snapshot();
    const lines = [
      '# HELP ciclo_api_uptime_seconds Uptime of the API process in seconds',
      '# TYPE ciclo_api_uptime_seconds gauge',
      `ciclo_api_uptime_seconds ${snapshot.uptimeSeconds}`,
      '# HELP ciclo_api_requests_total Total HTTP requests grouped by method route and status',
      '# TYPE ciclo_api_requests_total counter',
      '# HELP ciclo_api_request_duration_avg_ms Average request duration in milliseconds',
      '# TYPE ciclo_api_request_duration_avg_ms gauge',
      '# HELP ciclo_api_request_duration_max_ms Maximum request duration in milliseconds',
      '# TYPE ciclo_api_request_duration_max_ms gauge',
    ];

    for (const route of snapshot.routes) {
      const labels = `method="${route.method}",route="${route.route.replace(/"/g, '\\"')}",status_code="${route.statusCode}"`;
      lines.push(`ciclo_api_requests_total{${labels}} ${route.count}`);
      lines.push(`ciclo_api_request_duration_avg_ms{${labels}} ${route.avgDurationMs}`);
      lines.push(`ciclo_api_request_duration_max_ms{${labels}} ${route.maxDurationMs}`);
    }

    return `${lines.join('\n')}\n`;
  }
}
