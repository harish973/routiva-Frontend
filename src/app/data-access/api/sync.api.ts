import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client.service';
import {
  ChangesResponse,
  CompleteHabitRequest,
  CompletionDto,
  HabitDto,
  PreferencesDto,
  UpsertHabitRequest,
} from './api-contracts';

/** Habit, completion and settings endpoints used by the synchronisation engine. */
@Injectable({ providedIn: 'root' })
export class SyncApi {
  private readonly api = inject(ApiClient);

  upsertHabit(request: UpsertHabitRequest, idempotencyKey: string): Promise<HabitDto> {
    return this.api.put(`habits/${encodeURIComponent(request.id)}`, request, { idempotencyKey });
  }

  deleteHabit(habitId: string, idempotencyKey: string): Promise<void> {
    return this.api.delete(`habits/${encodeURIComponent(habitId)}`, { idempotencyKey });
  }

  completeHabit(habitId: string, request: CompleteHabitRequest, idempotencyKey: string): Promise<CompletionDto> {
    return this.api.post(`habits/${encodeURIComponent(habitId)}/complete`, request, { idempotencyKey });
  }

  undoCompletion(habitId: string, date: string, idempotencyKey: string): Promise<void> {
    return this.api.delete(`habits/${encodeURIComponent(habitId)}/completions/${encodeURIComponent(date)}`, {
      idempotencyKey,
    });
  }

  habitChanges(updatedSince: string | null): Promise<ChangesResponse<HabitDto>> {
    return this.api.get('habits', { params: updatedSince ? { updatedSince } : {} });
  }

  completionChanges(updatedSince: string | null): Promise<ChangesResponse<CompletionDto>> {
    return this.api.get('calendar/history', { params: updatedSince ? { updatedSince } : {} });
  }

  getPreferences(): Promise<PreferencesDto> {
    return this.api.get('settings/preferences');
  }

  putPreferences(preferences: PreferencesDto, idempotencyKey: string): Promise<PreferencesDto> {
    return this.api.put('settings/preferences', preferences, { idempotencyKey });
  }
}
