/**
 * Request and response shapes for the Routiva backend (NestJS, REST, /api/v1).
 * See docs/API-CONTRACT.md for the full list of endpoints and status codes.
 */
import { Completion } from '../../models/completion/completion.model';
import { Habit } from '../../models/habit/habit.model';
import { AuthTokens, User, UserPreferences } from '../../models/user/user.model';
import { DateKey } from '../../core/utils/date-key';

/** Server representation of a habit: the synchronisable fields without local sync state. */
export type HabitDto = Omit<Habit, 'syncState'>;

export type CompletionDto = Omit<Completion, 'syncState'>;

export interface AuthResponse {
  readonly user: User;
  readonly tokens: AuthTokens;
}

export interface RefreshRequest {
  readonly refreshToken: string;
}

export interface ForgotPasswordRequest {
  readonly email: string;
}

export interface UpsertHabitRequest extends HabitDto {
  /** The server version this edit was based on; 0 for a new habit. */
  readonly baseVersion: number;
}

export interface CompleteHabitRequest {
  readonly date: DateKey;
  readonly quantity: number;
  readonly timeZone: string;
  readonly completedAt: string;
}

/** Body of a 409 Conflict response. */
export interface ConflictResponse<T> {
  readonly current: T;
}

export interface ChangesResponse<T> {
  readonly items: readonly T[];
  /** Pass back as `updatedSince` on the next pull. */
  readonly cursor: string;
}

export interface DailySummaryDto {
  readonly date: DateKey;
  readonly due: number;
  readonly completed: number;
}

export interface GamificationProfileDto {
  readonly totalXp: number;
  readonly level: number;
}

export type PreferencesDto = UserPreferences;

/** Normalised error every API call rejects with. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** No response at all: offline, DNS failure, timeout. Safe to retry later. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isRetryable(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }
}
