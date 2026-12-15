import { DateKey } from '../../core/utils/date-key';
import { SyncMetadata } from '../sync/sync.model';

/**
 * Progress recorded for one habit on one local calendar day.
 *
 * The id is deterministic (`${habitId}:${date}`), so there can only ever be
 * one completion record per habit per day, on the device and on the server.
 * That is what makes completion idempotent and duplicate-proof.
 */
export interface Completion extends SyncMetadata {
  readonly habitId: string;
  readonly date: DateKey;
  /** Amount recorded towards the habit target. */
  readonly quantity: number;
  /** True once quantity reaches the habit target. */
  readonly completed: boolean;
  /** IANA timezone the device was in when the completion was recorded. */
  readonly timeZone: string;
  readonly completedAt: string;
}

export function completionId(habitId: string, date: DateKey): string {
  return `${habitId}:${date}`;
}
