import { Injectable, inject, signal } from '@angular/core';
import { LocalDatabaseService } from '../../data-access/local-storage/local-database.service';
import { SyncRequests, createOutboxEntry } from '../../data-access/synchronization/outbox';
import { DEFAULT_PREFERENCES, UserPreferences } from '../../models/user/user.model';

const PREFERENCES_KEY = 'preferences';

/** User preferences (theme, notifications, week start), stored locally and synced. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly db = inject(LocalDatabaseService);
  private readonly syncRequests = inject(SyncRequests);
  private readonly preferencesSignal = signal<UserPreferences>(DEFAULT_PREFERENCES);

  readonly preferences = this.preferencesSignal.asReadonly();

  async load(): Promise<void> {
    const stored = await this.db.getValue<UserPreferences>(PREFERENCES_KEY);
    this.preferencesSignal.set(stored ? { ...DEFAULT_PREFERENCES, ...stored } : DEFAULT_PREFERENCES);
  }

  reset(): void {
    this.preferencesSignal.set(DEFAULT_PREFERENCES);
  }

  async update(changes: Partial<Omit<UserPreferences, 'updatedAt'>>): Promise<void> {
    const next: UserPreferences = { ...this.preferencesSignal(), ...changes, updatedAt: new Date().toISOString() };
    this.preferencesSignal.set(next);
    if (!this.db.isOpen) {
      return;
    }
    await this.db.setValue(PREFERENCES_KEY, next);
    await this.db.queue(createOutboxEntry('preferences', 'me', 'upsert', next));
    this.syncRequests.request();
  }
}
