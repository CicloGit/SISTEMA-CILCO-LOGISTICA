import { loadApiRuntimeConfig, resetApiRuntimeConfigForTests } from './runtime-config';

describe('loadApiRuntimeConfig', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    resetApiRuntimeConfigForTests();
  });

  afterAll(() => {
    process.env = originalEnv;
    resetApiRuntimeConfigForTests();
  });

  it('requires an explicit JWT secret', () => {
    delete process.env.JWT_SECRET;

    expect(() => loadApiRuntimeConfig()).toThrow('JWT_SECRET is required');
  });

  it('rejects wildcard cors in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'super-secret-prod-value';
    process.env.API_CORS_ORIGINS = '*';

    expect(() => loadApiRuntimeConfig()).toThrow('API_CORS_ORIGINS must explicitly list allowed origins in production.');
  });

  it('loads explicit production config', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'super-secret-prod-value';
    process.env.API_CORS_ORIGINS = 'https://portal.example.com,https://ops.example.com';
    process.env.API_RATE_LIMIT_MAX = '80';
    process.env.API_RATE_LIMIT_WINDOW_MS = '45000';

    expect(loadApiRuntimeConfig()).toMatchObject({
      isProduction: true,
      jwtSecret: 'super-secret-prod-value',
      corsOrigins: ['https://portal.example.com', 'https://ops.example.com'],
      rateLimitMax: 80,
      rateLimitWindowMs: 45000,
    });
  });
});
