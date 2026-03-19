export interface WorkerNotification {
  channel: 'audit' | 'sla';
  level: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  payload?: Record<string, unknown>;
}

export class WorkerNotifier {
  constructor(
    private readonly webhookUrl?: string,
    private readonly webhookToken?: string,
    private readonly maxAttempts = 3,
    private readonly backoffMs = 1000,
  ) {}

  async notify(input: WorkerNotification): Promise<void> {
    console.log(
      JSON.stringify({
        scope: 'worker-notify',
        service: 'worker-events',
        channel: input.channel,
        level: input.level,
        title: input.title,
        message: input.message,
      }),
    );

    if (!this.webhookUrl) {
      return;
    }

    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };

    if (this.webhookToken) {
      headers.authorization = `Bearer ${this.webhookToken}`;
    }

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const response = await fetch(this.webhookUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            sentAt: new Date().toISOString(),
            ...input,
          }),
        });

        if (response.ok) {
          return;
        }

        console.error(
          JSON.stringify({
            scope: 'worker-webhook-failure',
            service: 'worker-events',
            attempt,
            status: response.status,
            statusText: response.statusText,
          }),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown error';
        console.error(
          JSON.stringify({
            scope: 'worker-webhook-error',
            service: 'worker-events',
            attempt,
            message,
          }),
        );
      }

      if (attempt < this.maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, this.backoffMs * attempt));
      }
    }
  }
}
