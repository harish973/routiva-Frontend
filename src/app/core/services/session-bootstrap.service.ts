import { Injectable, effect, inject, untracked } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { CompletionRepository } from '../../data-access/repositories/completion.repository';
import { HabitRepository } from '../../data-access/repositories/habit.repository';
import { SyncService } from '../../data-access/synchronization/sync.service';
import { AuthService } from '../authentication/auth.service';
import { ConnectivityService } from './connectivity.service';
import { GamificationService } from './gamification.service';
import { NotificationService } from './notification.service';
import { PreferencesService } from './preferences.service';
import { ProgressService } from './progress.service';
import { ThemeService } from './theme.service';

/**
 * Loads the signed-in user's local data, starts sync, and clears everything
 * from memory on sign-out. Also keeps reminders and achievements up to date
 * as data changes.
 */
@Injectable({ providedIn: 'root' })
export class SessionBootstrapService {
  private readonly auth = inject(AuthService);
  private readonly habits = inject(HabitRepository);
  private readonly completions = inject(CompletionRepository);
  private readonly preferences = inject(PreferencesService);
  private readonly gamification = inject(GamificationService);
  private readonly sync = inject(SyncService);
  private readonly notifications = inject(NotificationService);
  private readonly progress = inject(ProgressService);
  private readonly connectivity = inject(ConnectivityService);
  private readonly theme = inject(ThemeService);
  private loadedUserId: string | null = null;

  constructor() {
    effect(() => {
      const user = this.auth.user();
      untracked(() => void (user === null ? this.teardown() : this.loadFor(user.id)));
    });

    // Re-check achievements whenever completions or habits change.
    effect(() => {
      this.progress.sources();
      untracked(() => void this.gamification.evaluate());
    });

    // Keep OS reminders in step with habit settings.
    effect(() => {
      const habits = this.habits.activeHabits();
      const enabled = this.preferences.preferences().notifications.enabled;
      if (this.habits.loaded()) {
        untracked(() => void this.notifications.syncReminders(habits, enabled).catch(() => undefined));
      }
    });
  }

  async initialise(): Promise<void> {
    await Promise.all([this.theme.restore(), this.connectivity.start()]);
    await this.auth.restore();
    this.watchAppLifecycle();
  }

  private async loadFor(userId: string): Promise<void> {
    if (this.loadedUserId === userId) {
      return;
    }
    this.loadedUserId = userId;
    await Promise.all([this.habits.load(), this.completions.load(), this.preferences.load(), this.gamification.load()]);
    await this.gamification.evaluate();
    await this.sync.start();
  }

  private teardown(): void {
    this.loadedUserId = null;
    this.sync.stop();
    this.habits.reset();
    this.completions.reset();
    this.preferences.reset();
    this.gamification.reset();
  }

  private watchAppLifecycle(): void {
    const onResume = (): void => {
      this.progress.refreshToday();
      void this.sync.syncNow();
    };
    if (Capacitor.isNativePlatform()) {
      void App.addListener('resume', onResume);
    } else {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          onResume();
        }
      });
    }
    // Roll "today" over at midnight while the app stays open.
    setInterval(() => this.progress.refreshToday(), 60_000);
  }
}
