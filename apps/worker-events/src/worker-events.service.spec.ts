import { WorkerEventsService } from './worker-events.service';
import type { WorkerEventsConfig } from './config';

declare const describe: (name: string, fn: () => void | Promise<void>) => void;
declare const it: (name: string, fn: () => void | Promise<void>) => void;
declare const expect: (value: unknown) => {
  toBe: (expected: unknown) => void;
  toContain: (expected: string) => void;
  toHaveBeenCalledTimes: (expected: number) => void;
};
declare const jest: {
  fn: () => {
    mockResolvedValue: (value: unknown) => unknown;
    mockImplementation: (fn: (...args: unknown[]) => unknown) => unknown;
  };
};

describe('WorkerEventsService', () => {
  const config: WorkerEventsConfig = {
    nodeEnv: 'test',
    isProduction: false,
    workerName: 'worker-test',
    pollIntervalMs: 1000,
    batchSize: 10,
    alertThresholdHours: 24,
    healthPort: 3201,
    notifyMaxAttempts: 2,
    notifyBackoffMs: 10,
    checkpointFilePath: '.worker-state/worker-test.checkpoint.json',
  };

  it('tracks processed audit batches and prometheus metrics', async () => {
    const prisma = {
      auditEvent: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'audit-1',
            action: 'CREATED',
            entityType: 'ORDER',
            entityId: 'order-1',
            actorUserId: 'user-1',
            createdAt: new Date('2026-03-18T10:00:00.000Z'),
          },
        ]),
      },
      approval: {
        count: jest.fn().mockResolvedValue(0),
      },
      divergence: {
        count: jest.fn().mockResolvedValue(0),
      },
    } as any;
    const notifier = {
      notify: jest.fn().mockResolvedValue(undefined),
    } as any;
    const service = new WorkerEventsService(prisma, config, notifier);

    await service.runOnce();

    const status = service.getStatus();
    expect(status.runCount).toBe(1);
    expect(status.successCount).toBe(1);
    expect(status.lastAuditBatchSize).toBe(1);
    expect(status.lastProcessedAuditId).toBe('audit-1');
    expect(service.renderPrometheus()).toContain('ciclo_worker_runs_total 1');
    expect(notifier.notify).toHaveBeenCalledTimes(1);
  });

  it('skips overlapping runs', async () => {
    let release: () => void = () => undefined;
    const runningPromise = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prisma = {
      auditEvent: {
        findMany: jest.fn().mockImplementation(() => runningPromise.then(() => [])),
      },
      approval: {
        count: jest.fn().mockResolvedValue(0),
      },
      divergence: {
        count: jest.fn().mockResolvedValue(0),
      },
    } as any;
    const notifier = {
      notify: jest.fn().mockResolvedValue(undefined),
    } as any;
    const service = new WorkerEventsService(prisma, config, notifier);

    const firstRun = service.runOnce();
    await Promise.resolve();
    await service.runOnce();
    release();
    await firstRun;

    expect(service.getStatus().skippedRunCount).toBe(1);
  });
});
