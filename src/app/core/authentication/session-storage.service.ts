import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { AuthSession } from '../../models/user/user.model';

const SESSION_KEY = 'routiva.session';

/**
 * Persists the signed-in session (user profile and tokens) so the app can
 * start offline. Passwords are never stored.
 *
 * Capacitor Preferences maps to SharedPreferences on Android and
 * UserDefaults on iOS. These are app-private but not hardware-encrypted; see
 * the README's known limitations for the plan to move the refresh token into
 * Keychain / Android Keystore.
 */
@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  async load(): Promise<AuthSession | null> {
    const { value } = await Preferences.get({ key: SESSION_KEY });
    if (value === null) {
      return null;
    }
    try {
      const parsed = JSON.parse(value) as AuthSession;
      return parsed.user?.id && parsed.tokens?.refreshToken ? parsed : null;
    } catch {
      await this.clear();
      return null;
    }
  }

  async save(session: AuthSession): Promise<void> {
    await Preferences.set({ key: SESSION_KEY, value: JSON.stringify(session) });
  }

  async clear(): Promise<void> {
    await Preferences.remove({ key: SESSION_KEY });
  }
}
