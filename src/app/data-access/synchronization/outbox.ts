import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { OutboxEntry, SyncEntity, SyncOperation } from '../../models/sync/sync.model';

export function createOutboxEntry(
  entity: SyncEntity,
  entityId: string,
  operation: SyncOperation,
  payload: unknown,
  now: Date = new Date(),
): OutboxEntry {
  return {
    id: crypto.randomUUID(),
    entity,
    entityId,
    operation,
    payload,
    createdAt: now.toISOString(),
    attempts: 0,
    nextAttemptAt: now.toISOString(),
  };
}

const BASE_DELAY_MS = 5_000;
const MAX_DELAY_MS = 15 * 60_000;

/** Exponential backoff: 5 s, 10 s, 20 s … capped at 15 minutes. */
export function backoffDelayMs(attempts: number): number {
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1));
}

export function withFailedAttempt(entry: OutboxEntry, error: string, now: Date = new Date()): OutboxEntry {
  const attempts = entry.attempts + 1;
  return {
    ...entry,
    attempts,
    lastError: error,
    nextAttemptAt: new Date(now.getTime() + backoffDelayMs(attempts)).toISOString(),
  };
}

/**
 * Repositories call `request()` after a local write; the sync engine listens.
 * This keeps repositories independent of the sync engine.
 */
@Injectable({ providedIn: 'root' })
export class SyncRequests {
  private readonly subject = new Subject<void>();
  readonly requested$ = this.subject.asObservable();

  request(): void {
    this.subject.next();
  }
}
