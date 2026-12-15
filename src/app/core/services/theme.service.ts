import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Capacitor } from '@capacitor/core';
import { ThemePreference } from '../../models/user/user.model';

const THEME_KEY = 'routiva.theme';

/**
 * Applies light, dark or system theme by toggling `.theme-dark` on <html>.
 * The choice is kept on the device so the right theme shows before sign-in,
 * and mirrored into synced user preferences by the settings screen.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly preference = signal<ThemePreference>('system');
  private readonly systemPrefersDark = signal(false);

  readonly themePreference = this.preference.asReadonly();
  readonly isDark = computed(() =>
    this.preference() === 'system' ? this.systemPrefersDark() : this.preference() === 'dark',
  );

  constructor() {
    const media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (media) {
      this.systemPrefersDark.set(media.matches);
      const listener = (event: MediaQueryListEvent): void => this.systemPrefersDark.set(event.matches);
      media.addEventListener('change', listener);
      inject(DestroyRef).onDestroy(() => media.removeEventListener('change', listener));
    }

    effect(() => this.apply(this.isDark()));
  }

  async restore(): Promise<void> {
    const { value } = await Preferences.get({ key: THEME_KEY });
    if (value === 'light' || value === 'dark' || value === 'system') {
      this.preference.set(value);
    }
  }

  async setPreference(preference: ThemePreference): Promise<void> {
    this.preference.set(preference);
    await Preferences.set({ key: THEME_KEY, value: preference });
  }

  private apply(dark: boolean): void {
    const root = this.document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('theme-dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
    this.document.defaultView?.setTimeout(() => root.classList.remove('theme-transition'), 300);
    if (Capacitor.isNativePlatform()) {
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
    }
  }
}
