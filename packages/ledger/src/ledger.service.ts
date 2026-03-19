import { generateLedgerHash, stableStringify } from './hash';

export interface LedgerEventInput {
  entityType: string;
  entityId: string;
  eventType: string;
  payload: unknown;
  timestamp?: string;
}

export interface LedgerEvent {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  payload: unknown;
  timestamp: string;
  previousHash?: string;
  hash: string;
}

export class LedgerService {
  private readonly chain: LedgerEvent[] = [];

  appendEvent(input: LedgerEventInput): LedgerEvent {
    const previousHash = this.chain.at(-1)?.hash;
    const timestamp = input.timestamp ?? new Date().toISOString();
    const id = `${input.entityType}:${input.entityId}:${this.chain.length + 1}`;

    const digestSource = {
      id,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      payload: stableStringify(input.payload),
      timestamp,
    };

    const hash = generateLedgerHash(digestSource, previousHash);

    const event: LedgerEvent = {
      id,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      payload: input.payload,
      timestamp,
      previousHash,
      hash,
    };

    this.chain.push(event);
    return event;
  }

  listEvents(): LedgerEvent[] {
    return [...this.chain];
  }

  verifyIntegrity(): boolean {
    let previousHash: string | undefined;

    for (const event of this.chain) {
      const digestSource = {
        id: event.id,
        entityType: event.entityType,
        entityId: event.entityId,
        eventType: event.eventType,
        payload: stableStringify(event.payload),
        timestamp: event.timestamp,
      };

      const expectedHash = generateLedgerHash(digestSource, previousHash);
      if (event.hash !== expectedHash || event.previousHash !== previousHash) {
        return false;
      }

      previousHash = event.hash;
    }

    return true;
  }
}
