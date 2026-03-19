import { randomUUID } from 'crypto';

export function generateId(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function assertDefined<T>(value: T | null | undefined, message: string): T {
  if (value == null) {
    throw new Error(message);
  }

  return value;
}

export function groupBy<TItem, TKey extends string | number>(
  items: readonly TItem[],
  keySelector: (item: TItem) => TKey,
): Record<TKey, TItem[]> {
  return items.reduce((accumulator, item) => {
    const key = keySelector(item);
    const bucket = accumulator[key] ?? [];
    bucket.push(item);
    accumulator[key] = bucket;

    return accumulator;
  }, {} as Record<TKey, TItem[]>);
}

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
