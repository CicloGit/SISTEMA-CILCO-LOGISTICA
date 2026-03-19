export interface WorkerEventsConfig {
  nodeEnv: string;
  isProduction: boolean;
  workerName: string;
  pollIntervalMs: number;
  batchSize: number;
  alertThresholdHours: number;
  healthPort: number;
  webhookUrl?: string;
  webhookToken?: string;
  notifyMaxAttempts: number;
  notifyBackoffMs: number;
  checkpointFilePath: string;
}

function readNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

export function loadConfig(): WorkerEventsConfig {
  const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
  const isProduction = nodeEnv === 'production';
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const webhookUrl = process.env.WORKER_WEBHOOK_URL?.trim();
  const webhookToken = process.env.WORKER_WEBHOOK_TOKEN?.trim();

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to start worker-events.');
  }

  if (isProduction && webhookUrl && !webhookUrl.startsWith('https://')) {
    throw new Error('WORKER_WEBHOOK_URL must use https in production.');
  }

  if (webhookToken && !webhookUrl) {
    throw new Error('WORKER_WEBHOOK_TOKEN requires WORKER_WEBHOOK_URL to be configured.');
  }

  return {
    nodeEnv,
    isProduction,
    workerName: process.env.WORKER_NAME ?? 'worker-events-audit-monitor',
    pollIntervalMs: readNumber('WORKER_POLL_INTERVAL_MS', 30_000),
    batchSize: readNumber('WORKER_BATCH_SIZE', 100),
    alertThresholdHours: readNumber('WORKER_ALERT_THRESHOLD_HOURS', 24),
    healthPort: readNumber('WORKER_HEALTH_PORT', 3201),
    webhookUrl,
    webhookToken,
    notifyMaxAttempts: readNumber('WORKER_NOTIFY_MAX_ATTEMPTS', 3),
    notifyBackoffMs: readNumber('WORKER_NOTIFY_BACKOFF_MS', 1000),
    checkpointFilePath:
      process.env.WORKER_CHECKPOINT_FILE?.trim() ||
      `.worker-state/${process.env.WORKER_NAME ?? 'worker-events-audit-monitor'}.checkpoint.json`,
  };
}
