import { toMinor } from '@love/core';

import { ServiceError } from './service';

/** Reads what a service answered. A service can change without notice, and a missing number must never count as 0. */
export function reading(service: string) {
  const unreadable = () => new ServiceError(`${service} answered in a way that Love doesn’t understand. Love may need an update.`);
  return {
    unreadable,
    object(value: unknown): Record<string, unknown> {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) throw unreadable();
      return value as Record<string, unknown>;
    },
    list(value: unknown): unknown[] {
      if (!Array.isArray(value)) throw unreadable();
      return value;
    },
    text(value: unknown): string {
      if (typeof value !== 'string' || value === '') throw unreadable();
      return value;
    },
    /** They come as decimals, and from here on they are in the smallest unit. */
    amount(value: unknown): number {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw unreadable();
      return toMinor(value);
    },
  };
}
