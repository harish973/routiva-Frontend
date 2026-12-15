import { Injectable, inject, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { INITIAL_ONBOARDING, OnboardingState } from '../../models/user/user.model';
import { AuthService } from '../authentication/auth.service';

/**
 * Onboarding answers and progress, saved after every step so the user can
 * close the app mid-way and resume where they left off.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private readonly auth = inject(AuthService);
  private readonly stateSignal = signal<OnboardingState>(INITIAL_ONBOARDING);
  private loadedFor: string | null = null;

  readonly state = this.stateSignal.asReadonly();

  async ensureLoaded(): Promise<void> {
    const userId = this.auth.user()?.id ?? null;
    if (userId === null || this.loadedFor === userId) {
      return;
    }
    const { value } = await Preferences.get({ key: this.key(userId) });
    this.stateSignal.set(value ? { ...INITIAL_ONBOARDING, ...(JSON.parse(value) as Partial<OnboardingState>) } : INITIAL_ONBOARDING);
    this.loadedFor = userId;
  }

  async update(changes: Partial<OnboardingState>): Promise<void> {
    const next = { ...this.stateSignal(), ...changes };
    this.stateSignal.set(next);
    const userId = this.auth.user()?.id;
    if (userId !== undefined) {
      await Preferences.set({ key: this.key(userId), value: JSON.stringify(next) });
    }
  }

  complete(): Promise<void> {
    return this.update({ completed: true });
  }

  private key(userId: string): string {
    return `routiva.onboarding.${userId}`;
  }
}
