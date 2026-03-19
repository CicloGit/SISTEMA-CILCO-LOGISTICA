export interface AssistantPolicy {
  allowSensitiveData: boolean;
  maxContextTokens: number;
}

export interface AssistantContext {
  module: 'MPV_CICLO' | 'NEXUS' | 'PROJETO_CICLO';
  actorRole: string;
  goal: string;
  policy?: AssistantPolicy;
}

const DEFAULT_POLICY: AssistantPolicy = {
  allowSensitiveData: false,
  maxContextTokens: 6000,
};

export function buildSystemPrompt(context: AssistantContext): string {
  const policy = context.policy ?? DEFAULT_POLICY;
  const sensitiveRule = policy.allowSensitiveData
    ? 'Sensitive data can be processed only with explicit user confirmation.'
    : 'Never expose sensitive data, credentials, or personal identifiers.';

  return [
    'You are the Ciclo+ operational assistant.',
    `Current module: ${context.module}.`,
    `Current actor role: ${context.actorRole}.`,
    `Primary goal: ${context.goal}.`,
    sensitiveRule,
    `Context budget: ${policy.maxContextTokens} tokens.`,
    'Return actionable steps with traceability to affected modules.',
  ].join(' ');
}

export function redactSensitiveFields(payload: Record<string, unknown>): Record<string, unknown> {
  const sensitiveKeys = new Set(['password', 'token', 'secret', 'apiKey', 'document']);

  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => {
      if (sensitiveKeys.has(key)) {
        return [key, '[REDACTED]'];
      }

      return [key, value];
    }),
  );
}
