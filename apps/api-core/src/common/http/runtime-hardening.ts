import { randomUUID } from 'crypto';
import type { ApiRuntimeConfig } from '../../infrastructure/config/runtime-config';
import type { MetricsService } from '../../modules/health/metrics.service';

type RequestLike = {
  method?: string;
  originalUrl?: string;
  url?: string;
  ip?: string;
  socket?: { remoteAddress?: string | null };
  headers?: Record<string, string | string[] | undefined>;
};

type ResponseLike = {
  statusCode: number;
  setHeader(name: string, value: string): void;
  on(event: 'finish', listener: () => void): void;
};

type NextLike = () => void;

function resolveClientIp(request: RequestLike): string {
  const forwardedFor = request.headers?.['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
    return forwardedFor.split(',')[0]?.trim() || request.ip || request.socket?.remoteAddress || 'unknown';
  }
  return request.ip || request.socket?.remoteAddress || 'unknown';
}

export function buildCorsOptions(config: ApiRuntimeConfig): {
  origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => void;
  methods: string[];
  allowedHeaders: string[];
  exposedHeaders: string[];
} {
  return {
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS blocked for origin ${origin}`));
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  };
}

export function securityHeadersMiddleware(request: RequestLike, response: ResponseLike, next: NextLike): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  response.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  const forwardedProto = request.headers?.['x-forwarded-proto'];
  const isHttps = forwardedProto === 'https';
  if (isHttps) {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

export function requestContextMiddleware(config: ApiRuntimeConfig, metricsService?: MetricsService) {
  return (request: RequestLike, response: ResponseLike, next: NextLike): void => {
    const requestIdHeader = request.headers?.['x-request-id'];
    const requestId =
      typeof requestIdHeader === 'string' && requestIdHeader.trim()
        ? requestIdHeader.trim()
        : randomUUID();
    const startedAt = Date.now();
    response.setHeader('X-Request-Id', requestId);
    response.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      metricsService?.recordRequest(
        request.method ?? 'GET',
        request.originalUrl ?? request.url ?? '/',
        response.statusCode,
        durationMs,
      );
      if (!config.logRequests) {
        return;
      }
      const logEntry = {
        scope: 'api-request',
        requestId,
        method: request.method ?? 'GET',
        path: request.originalUrl ?? request.url ?? '/',
        statusCode: response.statusCode,
        durationMs,
        ip: resolveClientIp(request),
      };
      console.log(JSON.stringify(logEntry));
    });
    next();
  };
}

export function rateLimitMiddleware(config: ApiRuntimeConfig) {
  const requests = new Map<string, { count: number; resetAt: number }>();

  return (request: RequestLike, response: ResponseLike, next: NextLike): void => {
    const path = request.originalUrl ?? request.url ?? '/';
    if (path.startsWith('/api/health')) {
      next();
      return;
    }

    const now = Date.now();
    const key = `${resolveClientIp(request)}:${request.method ?? 'GET'}`;
    const entry = requests.get(key);
    if (!entry || entry.resetAt <= now) {
      requests.set(key, { count: 1, resetAt: now + config.rateLimitWindowMs });
      next();
      return;
    }

    entry.count += 1;
    requests.set(key, entry);
    const remaining = Math.max(config.rateLimitMax - entry.count, 0);
    response.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
    response.setHeader('X-RateLimit-Remaining', String(remaining));
    response.setHeader('X-RateLimit-Reset', new Date(entry.resetAt).toISOString());

    if (entry.count > config.rateLimitMax) {
      response.statusCode = 429;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      response.setHeader('X-RateLimit-Policy', `${config.rateLimitMax};w=${Math.ceil(config.rateLimitWindowMs / 1000)}`);
      (response as { end?: (body?: string) => void }).end?.(
        JSON.stringify({
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'Rate limit exceeded for this client.',
        }),
      );
      return;
    }

    next();
  };
}
