import {
  ApprovalStatus,
  DivergenceStatus,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { dirname, resolve } from 'path';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { WorkerEventsConfig } from './config';
import { WorkerNotifier } from './notifier';

type WorkerCheckpoint = {
  workerName: string;
  lastProcessedAuditId?: string;
  lastProcessedAuditAt?: string;
};

export interface WorkerRuntimeStatus {
  workerName: string;
  lastRunAt?: string;
  lastSuccessAt?: string;
  lastFailureAt?: string;
  lastError?: string;
  lastProcessedAuditId?: string;
  lastProcessedAuditAt?: string;
  runCount?: number;
  successCount?: number;
  failureCount?: number;
  notificationsSent?: number;
  lastAuditBatchSize?: number;
  lastPendingApprovals?: number;
  lastOpenDivergences?: number;
  skippedRunCount?: number;
  checkpointLoadedAt?: string;
}

export class WorkerEventsService {
  private checkpoint: WorkerCheckpoint;
  private runtimeStatus: WorkerRuntimeStatus;
  private isRunning = false;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: WorkerEventsConfig,
    private readonly notifier: WorkerNotifier,
  ) {
    this.checkpoint = {
      workerName: config.workerName,
    };
    this.runtimeStatus = {
      workerName: config.workerName,
      runCount: 0,
      successCount: 0,
      failureCount: 0,
      notificationsSent: 0,
      skippedRunCount: 0,
    };
  }

  async initialize(): Promise<void> {
    await this.loadCheckpoint();
  }

  async runOnce(): Promise<void> {
    if (this.isRunning) {
      this.runtimeStatus.skippedRunCount = (this.runtimeStatus.skippedRunCount ?? 0) + 1;
      return;
    }

    this.isRunning = true;
    this.runtimeStatus.lastRunAt = new Date().toISOString();
    this.runtimeStatus.runCount = (this.runtimeStatus.runCount ?? 0) + 1;

    try {
      await Promise.all([this.processAuditEvents(), this.scanSlaAlerts()]);
      this.runtimeStatus.lastSuccessAt = new Date().toISOString();
      this.runtimeStatus.successCount = (this.runtimeStatus.successCount ?? 0) + 1;
      this.runtimeStatus.lastError = undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.runtimeStatus.lastFailureAt = new Date().toISOString();
      this.runtimeStatus.failureCount = (this.runtimeStatus.failureCount ?? 0) + 1;
      this.runtimeStatus.lastError = message;
      throw error;
    } finally {
      this.isRunning = false;
    }
  }

  getStatus(): WorkerRuntimeStatus {
    return {
      ...this.runtimeStatus,
      lastProcessedAuditAt: this.checkpoint.lastProcessedAuditAt,
      lastProcessedAuditId: this.checkpoint.lastProcessedAuditId,
    };
  }

  renderPrometheus(): string {
    const status = this.getStatus();
    const lines = [
      '# HELP ciclo_worker_runs_total Total runs executed by worker-events',
      '# TYPE ciclo_worker_runs_total counter',
      `ciclo_worker_runs_total ${status.runCount ?? 0}`,
      '# HELP ciclo_worker_success_total Total successful runs executed by worker-events',
      '# TYPE ciclo_worker_success_total counter',
      `ciclo_worker_success_total ${status.successCount ?? 0}`,
      '# HELP ciclo_worker_failure_total Total failed runs executed by worker-events',
      '# TYPE ciclo_worker_failure_total counter',
      `ciclo_worker_failure_total ${status.failureCount ?? 0}`,
      '# HELP ciclo_worker_notifications_total Total notifications sent by worker-events',
      '# TYPE ciclo_worker_notifications_total counter',
      `ciclo_worker_notifications_total ${status.notificationsSent ?? 0}`,
      '# HELP ciclo_worker_last_audit_batch_size Last processed audit batch size',
      '# TYPE ciclo_worker_last_audit_batch_size gauge',
      `ciclo_worker_last_audit_batch_size ${status.lastAuditBatchSize ?? 0}`,
      '# HELP ciclo_worker_last_pending_approvals Last observed pending approvals backlog',
      '# TYPE ciclo_worker_last_pending_approvals gauge',
      `ciclo_worker_last_pending_approvals ${status.lastPendingApprovals ?? 0}`,
      '# HELP ciclo_worker_last_open_divergences Last observed open divergences backlog',
      '# TYPE ciclo_worker_last_open_divergences gauge',
      `ciclo_worker_last_open_divergences ${status.lastOpenDivergences ?? 0}`,
      '# HELP ciclo_worker_skipped_runs_total Total worker cycles skipped due to overlap protection',
      '# TYPE ciclo_worker_skipped_runs_total counter',
      `ciclo_worker_skipped_runs_total ${status.skippedRunCount ?? 0}`,
    ];
    return `${lines.join('\n')}\n`;
  }

  private async processAuditEvents(): Promise<void> {
    const where = this.buildAuditWhere();
    const batch = await this.prisma.auditEvent.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: this.config.batchSize,
    });

    if (!batch.length) {
      this.runtimeStatus.lastAuditBatchSize = 0;
      return;
    }

    this.runtimeStatus.lastAuditBatchSize = batch.length;

    for (const event of batch) {
      const level = this.classifyAuditLevel(event.action, event.entityType);
      await this.notifier.notify({
        channel: 'audit',
        level,
        title: `${event.entityType}:${event.action}`,
        message: `entityId=${event.entityId}`,
        payload: {
          auditEventId: event.id,
          actorUserId: event.actorUserId ?? null,
          createdAt: event.createdAt.toISOString(),
        },
      });
      this.runtimeStatus.notificationsSent = (this.runtimeStatus.notificationsSent ?? 0) + 1;
    }

    const last = batch[batch.length - 1];
    this.checkpoint.lastProcessedAuditAt = last.createdAt.toISOString();
    this.checkpoint.lastProcessedAuditId = last.id;
    await this.saveCheckpoint();
  }

  private async scanSlaAlerts(): Promise<void> {
    const thresholdDate = new Date(
      Date.now() - this.config.alertThresholdHours * 60 * 60 * 1000,
    );

    const [pendingApprovals, criticalDivergences] = await Promise.all([
      this.prisma.approval.count({
        where: {
          status: ApprovalStatus.PENDING,
          requestedAt: { lte: thresholdDate },
        },
      }),
      this.prisma.divergence.count({
        where: {
          status: {
            in: [DivergenceStatus.OPEN, DivergenceStatus.UNDER_REVIEW],
          },
          detectedAt: { lte: thresholdDate },
        },
      }),
    ]);

    this.runtimeStatus.lastPendingApprovals = pendingApprovals;
    this.runtimeStatus.lastOpenDivergences = criticalDivergences;

    if (pendingApprovals === 0 && criticalDivergences === 0) {
      return;
    }

    await this.notifier.notify({
      channel: 'sla',
      level: 'warning',
      title: 'SLA backlog detected',
      message: `pendingApprovals=${pendingApprovals}, openDivergences=${criticalDivergences}`,
      payload: {
        thresholdHours: this.config.alertThresholdHours,
        pendingApprovals,
        openDivergences: criticalDivergences,
      },
    });
    this.runtimeStatus.notificationsSent = (this.runtimeStatus.notificationsSent ?? 0) + 1;
  }

  private buildAuditWhere(): Prisma.AuditEventWhereInput {
    if (!this.checkpoint.lastProcessedAuditAt) {
      return {};
    }

    const after = new Date(this.checkpoint.lastProcessedAuditAt);
    const lastId = this.checkpoint.lastProcessedAuditId;

    return {
      OR: [
        { createdAt: { gt: after } },
        {
          AND: [{ createdAt: after }, ...(lastId ? [{ id: { gt: lastId } }] : [])],
        },
      ],
    };
  }

  private classifyAuditLevel(
    action: string,
    entityType: string,
  ): 'info' | 'warning' | 'critical' {
    const key = `${entityType}:${action}`.toUpperCase();

    if (
      key.includes('REJECT') ||
      key.includes('FAILED') ||
      key.includes('CANCEL')
    ) {
      return 'critical';
    }
    if (key.includes('UPDATED') || key.includes('UNDER_REVIEW')) {
      return 'warning';
    }
    return 'info';
  }

  private async loadCheckpoint(): Promise<void> {
    const filePath = resolve(this.config.checkpointFilePath);
    try {
      const raw = await readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkerCheckpoint>;
      this.checkpoint = {
        workerName: this.config.workerName,
        lastProcessedAuditAt:
          typeof parsed.lastProcessedAuditAt === 'string' ? parsed.lastProcessedAuditAt : undefined,
        lastProcessedAuditId:
          typeof parsed.lastProcessedAuditId === 'string' ? parsed.lastProcessedAuditId : undefined,
      };
      this.runtimeStatus.checkpointLoadedAt = new Date().toISOString();
    } catch {
      this.checkpoint = {
        workerName: this.config.workerName,
      };
    }
  }

  private async saveCheckpoint(): Promise<void> {
    const filePath = resolve(this.config.checkpointFilePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(
      filePath,
      JSON.stringify(
        {
          ...this.checkpoint,
          savedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      'utf8',
    );
  }
}
