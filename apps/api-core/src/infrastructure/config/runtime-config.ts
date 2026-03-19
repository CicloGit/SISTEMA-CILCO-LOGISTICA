export interface ApiRuntimeConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  jwtSecret: string;
  corsOrigins: string[];
  trustProxy: boolean;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  logRequests: boolean;
}

let cachedConfig: ApiRuntimeConfig | null = null;

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function readBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (!raw) {
    return fallback;
  }
  if (['1', 'true', 'yes', 'on'].includes(raw)) {
    return true;
  }
  if (['0', 'false', 'no', 'off'].includes(raw)) {
    return false;
  }
  return fallback;
}

function parseOrigins(raw: string | undefined, isProduction: boolean): string[] {
  if (!raw?.trim()) {
    return isProduction ? [] : ['*'];
  }
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildConfig(): ApiRuntimeConfig {
  const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
  const isProduction = nodeEnv === 'production';
  const jwtSecret = process.env.JWT_SECRET?.trim() || '';
  const corsOrigins = parseOrigins(process.env.API_CORS_ORIGINS, isProduction);

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is required to start the API.');
  }

  if (isProduction) {
    const insecureJwtSecrets = new Set(['change-me-in-production', 'ciclo-plus-dev-secret-change-in-prod']);
    if (insecureJwtSecrets.has(jwtSecret)) {
      throw new Error('JWT_SECRET must be changed before starting the API in production.');
    }
    if (!corsOrigins.length || corsOrigins.includes('*')) {
      throw new Error('API_CORS_ORIGINS must explicitly list allowed origins in production.');
    }
  }

  return {
    nodeEnv,
    isProduction,
    port: readNumber('PORT', readNumber('API_PORT', 3000)),
    jwtSecret,
    corsOrigins,
    trustProxy: readBoolean('API_TRUST_PROXY', isProduction),
    rateLimitWindowMs: readNumber('API_RATE_LIMIT_WINDOW_MS', 60_000),
    rateLimitMax: readNumber('API_RATE_LIMIT_MAX', 120),
    logRequests: readBoolean('API_LOG_REQUESTS', true),
  };
}

export function loadApiRuntimeConfig(): ApiRuntimeConfig {
  cachedConfig ??= buildConfig();
  return cachedConfig;
}

export function resetApiRuntimeConfigForTests(): void {
  cachedConfig = null;
}
