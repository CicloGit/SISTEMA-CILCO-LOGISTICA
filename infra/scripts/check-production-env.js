const fs = require('fs');
const path = require('path');

const envPath = path.resolve(process.cwd(), '.env.production');
const requiredKeys = [
  'NODE_ENV',
  'DATABASE_URL',
  'JWT_SECRET',
  'API_BASE_URL',
  'API_CORS_ORIGINS',
  'API_TRUST_PROXY',
  'POSTGRES_DB',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'PORTAL_SECURE_COOKIES',
  'PORTAL_SESSION_SECRET',
  'PORTAL_PUBLIC_URLS_JSON',
  'GATEWAY_PORT',
];
const requiredPortalApps = [
  '@ciclo-plus/web-franqueadora',
  '@ciclo-plus/web-franquia',
  '@ciclo-plus/web-fornecedor',
  '@ciclo-plus/web-produtor',
  '@ciclo-plus/web-tecnico',
  '@ciclo-plus/web-logistica',
  '@ciclo-plus/web-cliente',
];

function parseEnv(content) {
  const result = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const separator = line.indexOf('=');
    if (separator < 0) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function isWeakSecret(secret) {
  if (!secret) {
    return true;
  }
  const normalized = secret.toLowerCase();
  return (
    secret.length < 32 ||
    normalized.includes('change-me') ||
    normalized.includes('change_me') ||
    normalized.includes('example') ||
    normalized.includes('secret')
  );
}

function looksLikeHttps(url) {
  return /^https:\/\//i.test(url);
}

if (!fs.existsSync(envPath)) {
  console.error(`[env-check] missing file: ${envPath}`);
  process.exit(1);
}

const env = parseEnv(fs.readFileSync(envPath, 'utf8'));
const errors = [];
const warnings = [];

for (const key of requiredKeys) {
  if (!env[key]) {
    errors.push(`missing required variable ${key}`);
  }
}

if (env.NODE_ENV && env.NODE_ENV !== 'production') {
  errors.push(`NODE_ENV must be production, received "${env.NODE_ENV}"`);
}

if (isWeakSecret(env.JWT_SECRET)) {
  errors.push('JWT_SECRET is weak or still looks like placeholder');
}

if (isWeakSecret(env.PORTAL_SESSION_SECRET)) {
  errors.push('PORTAL_SESSION_SECRET is weak or still looks like placeholder');
}

if (isWeakSecret(env.POSTGRES_PASSWORD)) {
  warnings.push('POSTGRES_PASSWORD looks weak for production');
}

if (env.API_CORS_ORIGINS === '*') {
  errors.push('API_CORS_ORIGINS cannot be "*" in production');
}

if (env.API_TRUST_PROXY !== 'true') {
  warnings.push('API_TRUST_PROXY should usually be true behind gateway/proxy');
}

if (!looksLikeHttps(env.API_BASE_URL)) {
  warnings.push('API_BASE_URL is not https; this is only acceptable for controlled local/staging use');
}

if (env.PORTAL_SECURE_COOKIES === 'true' && !looksLikeHttps(env.API_CORS_ORIGINS)) {
  warnings.push('PORTAL_SECURE_COOKIES=true with non-https API_CORS_ORIGINS may break login cookies outside secure proxy setups');
}

if (env.DATABASE_URL && env.POSTGRES_PASSWORD && !env.DATABASE_URL.includes(env.POSTGRES_PASSWORD)) {
  warnings.push('DATABASE_URL does not appear to use the same POSTGRES_PASSWORD value');
}

let portalUrls;
try {
  const rawPortalUrls = env.PORTAL_PUBLIC_URLS_JSON || '{}';
  portalUrls = JSON.parse(rawPortalUrls.replace(/\\"/g, '"'));
} catch (error) {
  errors.push(`PORTAL_PUBLIC_URLS_JSON is invalid JSON: ${error.message}`);
}

if (portalUrls) {
  for (const portalApp of requiredPortalApps) {
    if (!portalUrls[portalApp]) {
      errors.push(`PORTAL_PUBLIC_URLS_JSON missing ${portalApp}`);
      continue;
    }
    if (env.PORTAL_SECURE_COOKIES === 'true' && !looksLikeHttps(portalUrls[portalApp])) {
      warnings.push(`${portalApp} public URL is not https while secure cookies are enabled`);
    }
  }
}

if (warnings.length > 0) {
  console.warn('[env-check] warnings:');
  for (const warning of warnings) {
    console.warn(`- ${warning}`);
  }
}

if (errors.length > 0) {
  console.error('[env-check] errors:');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log('[env-check] .env.production passed');
