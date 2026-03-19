import { HttpException, HttpStatus } from '@nestjs/common';
import { ApiExceptionFilter } from '../exceptions/api-exception.filter';
import {
  buildCorsOptions,
  rateLimitMiddleware,
  requestContextMiddleware,
  securityHeadersMiddleware,
} from './runtime-hardening';
import type { ApiRuntimeConfig } from '../../infrastructure/config/runtime-config';

describe('runtime hardening', () => {
  const runtimeConfig: ApiRuntimeConfig = {
    nodeEnv: 'test',
    isProduction: false,
    port: 3000,
    jwtSecret: 'test-secret',
    corsOrigins: ['https://portal.example.com'],
    trustProxy: false,
    rateLimitWindowMs: 60_000,
    rateLimitMax: 2,
    logRequests: false,
  };

  it('allows only configured origins', () => {
    const corsOptions = buildCorsOptions(runtimeConfig);

    const allowedCallback = jest.fn();
    corsOptions.origin('https://portal.example.com', allowedCallback);
    expect(allowedCallback).toHaveBeenCalledWith(null, true);

    const blockedCallback = jest.fn();
    corsOptions.origin('https://blocked.example.com', blockedCallback);
    expect(blockedCallback.mock.calls[0]?.[0]).toBeInstanceOf(Error);
  });

  it('applies security headers and request id', () => {
    const headers = new Map<string, string>();
    const response = {
      statusCode: 200,
      setHeader: (name: string, value: string) => headers.set(name, value),
      on: jest.fn(),
    };
    const request = {
      headers: {},
      method: 'GET',
      url: '/api/health/live',
    };

    securityHeadersMiddleware(request, response, jest.fn());
    requestContextMiddleware(runtimeConfig)(request, response, jest.fn());

    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('X-Request-Id')).toBeTruthy();
  });

  it('limits requests beyond the configured threshold', () => {
    const middleware = rateLimitMiddleware(runtimeConfig);
    const createResponse = () => {
      const headers = new Map<string, string>();
      return {
        statusCode: 200,
        body: '',
        setHeader: (name: string, value: string) => headers.set(name, value),
        on: jest.fn(),
        end(body?: string) {
          this.body = body ?? '';
        },
        headers,
      };
    };
    const request = {
      headers: { 'x-forwarded-for': '198.51.100.10' },
      method: 'POST',
      url: '/api/auth/login',
    };

    const next = jest.fn();
    middleware(request, createResponse(), next);
    middleware(request, createResponse(), next);
    const blockedResponse = createResponse();
    middleware(request, blockedResponse, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(blockedResponse.statusCode).toBe(429);
    expect(blockedResponse.body).toContain('Rate limit exceeded');
  });

  it('adds request id to formatted exception responses', () => {
    const responseBody: { statusCode?: number; body?: unknown; headers: Map<string, string> } = {
      headers: new Map([['X-Request-Id', 'req-123']]),
    };
    const response = {
      status(statusCode: number) {
        responseBody.statusCode = statusCode;
        return this;
      },
      json(body: unknown) {
        responseBody.body = body;
      },
      getHeader(name: string) {
        return responseBody.headers.get(name);
      },
    };
    const request = {
      method: 'GET',
      url: '/api/test',
      headers: {},
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as never;

    new ApiExceptionFilter(runtimeConfig).catch(
      new HttpException({ message: 'forbidden' }, HttpStatus.FORBIDDEN),
      host,
    );

    expect(responseBody.statusCode).toBe(403);
    expect(responseBody.body).toMatchObject({
      message: 'forbidden',
      requestId: 'req-123',
    });
  });
});
