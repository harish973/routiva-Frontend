/** Fields every locally persisted, synchronisable record carries. */
export interface SyncMetadata {
  /** Client-generated UUID, also used as the server id. */
  readonly id: string;
  /** ISO timestamp of the last local or server change. */
  readonly updatedAt: string;
  /** Server version number, 0 until the server has accepted the record. */
  readonly version: number;
  readonly syncState: SyncState;
  /** Tombstone: deleted records are kept until the server confirms the delete. */
  readonly deletedAt?: string;
}

export type SyncState = 'synced' | 'pending' | 'conflict';

export type SyncEntity = 'habit' | 'completion' | 'preferences';

export type SyncOperation = 'upsert' | 'delete';

/** One queued change waiting to be sent to the backend. */
export interface OutboxEntry {
  /** Idempotency key sent as the Idempotency-Key header. */
  readonly id: string;
  readonly entity: SyncEntity;
  readonly entityId: string;
  readonly operation: SyncOperation;
  readonly payload: unknown;
  readonly createdAt: string;
  readonly attempts: number;
  readonly lastError?: string;
  /** Earliest time the next attempt may run (exponential backoff). */
  readonly nextAttemptAt: string;
}

/** A local change the server rejected because it had a newer version. */
export interface SyncConflict {
  readonly id: string;
  readonly entity: SyncEntity;
  readonly entityId: string;
  readonly localCopy: unknown;
  readonly serverCopy: unknown;
  readonly detectedAt: string;
}

export type SyncStatus =
  | { readonly kind: 'local-only' }
  | { readonly kind: 'offline'; readonly pending: number }
  | { readonly kind: 'syncing'; readonly pending: number }
  | { readonly kind: 'synced'; readonly lastSyncedAt: string }
  | { readonly kind: 'error'; readonly pending: number; readonly message: string };
