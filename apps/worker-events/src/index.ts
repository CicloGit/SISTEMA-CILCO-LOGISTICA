import { createServer } from 'http';
import { PrismaClient } from '@prisma/client';
import { loadConfig } from './config';
import { WorkerNotifier } from './notifier';
import { WorkerEventsService } from './worker-events.service';

async function bootstrap() {
  const config = loadConfig();
  const prisma = new PrismaClient();
  const notifier = new WorkerNotifier(
    config.webhookUrl,
    config.webhookToken,
    config.notifyMaxAttempts,
    config.notifyBackoffMs,
  );
  const workerService = new WorkerEventsService(prisma, config, notifier);
  const startedAt = new Date().toISOString();
  await workerService.initialize();

  console.log(
    JSON.stringify({
      scope: 'worker-startup',
      service: 'worker-events',
      nodeEnv: config.nodeEnv,
      pollIntervalMs: config.pollIntervalMs,
      batchSize: config.batchSize,
      thresholdHours: config.alertThresholdHours,
      healthPort: config.healthPort,
      webhookConfigured: Boolean(config.webhookUrl),
      checkpointFilePath: config.checkpointFilePath,
      notifyMaxAttempts: config.notifyMaxAttempts,
      notifyBackoffMs: config.notifyBackoffMs,
    }),
  );

  const healthServer = createServer((_request, response) => {
    const url = new URL(_request.url ?? '/', 'http://localhost');
    const status = workerService.getStatus();
    const isReady = Boolean(status.lastSuccessAt);

    if (url.pathname === '/healthz') {
      response.statusCode = 200;
      response.setHeader('content-type', 'application/json; charset=utf-8');
      response.end(
        JSON.stringify({
          status: 'ok',
          service: 'worker-events',
          startedAt,
          runtime: status,
        }),
      );
      return;
    }

    if (url.pathname === '/readyz') {
      response.statusCode = isReady ? 200 : 503;
      response.setHeader('content-type', 'application/json; charset=utf-8');
      response.end(
        JSON.stringify({
          status: isReady ? 'ready' : 'initializing',
          service: 'worker-events',
          startedAt,
          runtime: status,
        }),
      );
      return;
    }

    if (url.pathname === '/metrics') {
      response.statusCode = 200;
      response.setHeader('content-type', 'application/json; charset=utf-8');
      response.end(
        JSON.stringify({
          service: 'worker-events',
          startedAt,
          metrics: workerService.getStatus(),
        }),
      );
      return;
    }

    if (url.pathname === '/metrics/prometheus') {
      response.statusCode = 200;
      response.setHeader('content-type', 'text/plain; version=0.0.4; charset=utf-8');
      response.end(workerService.renderPrometheus());
      return;
    }

    response.statusCode = 404;
    response.setHeader('content-type', 'application/json; charset=utf-8');
    response.end(
      JSON.stringify({
        status: 'not_found',
        availableRoutes: ['/healthz', '/readyz', '/metrics', '/metrics/prometheus'],
      }),
    );
  });

  healthServer.listen(config.healthPort, () => {
    console.log(
      JSON.stringify({
        scope: 'worker-health-server',
        service: 'worker-events',
        healthPort: config.healthPort,
      }),
    );
  });

  const run = async () => {
    try {
      await workerService.runOnce();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      console.error(
        JSON.stringify({
          scope: 'worker-cycle-failure',
          service: 'worker-events',
          message,
        }),
      );
    }
  };

  await run();
  const timer = setInterval(run, config.pollIntervalMs);

  const shutdown = async (signal: string) => {
    clearInterval(timer);
    healthServer.close();
    await prisma.$disconnect();
    console.log(
      JSON.stringify({
        scope: 'worker-shutdown',
        service: 'worker-events',
        signal,
      }),
    );
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : 'unknown error';
  console.error(
    JSON.stringify({
      scope: 'worker-startup-failure',
      service: 'worker-events',
      message,
    }),
  );
  process.exit(1);
});
