import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createPortalServer } from './portal-server';

async function runSmokeChecks(): Promise<void> {
  const basicServer = createPortalServer({
    manifest: {
      app: '@ciclo-plus/test-portal',
      module: 'test',
      audience: 'qa',
      routes: ['/dashboard'],
    },
    dataSources: [],
    routeViews: [
      {
        route: '/dashboard',
        title: 'Dashboard',
        description: 'Smoke test',
      },
    ],
    port: 0,
    apiBaseUrl: 'http://localhost:3000/api',
    moduleGroup: 'MPV_CICLO',
    auth: {
      enabled: false,
      sessionSecret: 'test-secret',
    },
  });

  basicServer.listen(0);
  await once(basicServer, 'listening');
  const basicAddress = basicServer.address();
  assert(basicAddress && typeof basicAddress === 'object');
  const basicBaseUrl = `http://127.0.0.1:${basicAddress.port}`;

  try {
    const manifestResponse = await fetch(`${basicBaseUrl}/manifest`);
    assert.equal(manifestResponse.status, 200);
    const manifest = (await manifestResponse.json()) as { app: string };
    assert.equal(manifest.app, '@ciclo-plus/test-portal');

    const homeResponse = await fetch(`${basicBaseUrl}/dashboard`);
    assert.equal(homeResponse.status, 200);
    const homeHtml = await homeResponse.text();
    assert.match(homeHtml, /Painel Operacional/);
  } finally {
    await new Promise<void>((resolve, reject) => basicServer.close((error) => (error ? reject(error) : resolve())));
  }

  const authServer = createPortalServer({
    manifest: {
      app: '@ciclo-plus/test-portal',
      module: 'test',
      audience: 'qa',
      routes: ['/dashboard'],
    },
    dataSources: [],
    routeViews: [
      {
        route: '/dashboard',
        title: 'Dashboard',
        description: 'Smoke test',
      },
    ],
    port: 0,
    apiBaseUrl: 'http://localhost:3000/api',
    moduleGroup: 'MPV_CICLO',
    auth: {
      allowedRoles: ['PLATFORM_ADMIN'],
      sessionSecret: 'test-secret',
      secureCookies: true,
    },
  });

  authServer.listen(0);
  await once(authServer, 'listening');
  const authAddress = authServer.address();
  assert(authAddress && typeof authAddress === 'object');
  const authBaseUrl = `http://127.0.0.1:${authAddress.port}`;
  const originalFetch = global.fetch;
  global.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith(authBaseUrl)) {
      return originalFetch(input, init);
    }
    if (url.endsWith('/auth/login')) {
      return new Response(
        JSON.stringify({
          accessToken: 'token-123',
          user: {
            id: 'user-1',
            fullName: 'Portal Admin',
            email: 'admin@example.com',
            role: 'PLATFORM_ADMIN',
            isActive: true,
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }) as typeof fetch;

  try {
    const loginResponse = await fetch(`${authBaseUrl}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@example.com',
        password: 'secret',
        next: '/dashboard',
      }),
      redirect: 'manual',
    });

    assert.equal(loginResponse.status, 302);
    const cookieHeader = loginResponse.headers.get('set-cookie') || '';
    assert.match(cookieHeader, /HttpOnly/);
    assert.match(cookieHeader, /SameSite=Lax/);
    assert.match(cookieHeader, /Secure/);
    assert.match(cookieHeader, /\./);
  } finally {
    await new Promise<void>((resolve, reject) => authServer.close((error) => (error ? reject(error) : resolve())));
    global.fetch = originalFetch;
  }
}

runSmokeChecks().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
