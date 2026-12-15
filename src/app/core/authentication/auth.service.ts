import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiError, AuthResponse } from '../../data-access/api/api-contracts';
import { LocalDatabaseService } from '../../data-access/local-storage/local-database.service';
import { AuthSession, RegisterRequest, ResetPasswordRequest, SignInRequest, User } from '../../models/user/user.model';
import { AUTH_BACKEND } from './auth-backend';
import { DevelopmentAuthBackend } from './development-auth.backend';
import { SessionStorageService } from './session-storage.service';

export type AuthStatus = 'restoring' | 'authenticated' | 'anonymous';

/** Refresh the access token this long before it actually expires. */
const REFRESH_MARGIN_MS = 60_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly backend = inject(AUTH_BACKEND);
  private readonly storage = inject(SessionStorageService);
  private readonly localDb = inject(LocalDatabaseService);

  private readonly session = signal<AuthSession | null>(null);
  private readonly statusSignal = signal<AuthStatus>('restoring');
  private refreshInFlight: Promise<string | null> | null = null;

  readonly status = this.statusSignal.asReadonly();
  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.statusSignal() === 'authenticated');
  readonly isDevelopmentBackend = this.backend.kind === 'development';

  /**
   * Restores the last session at startup. Works offline: if the server cannot
   * be reached the cached profile is used and tokens are refreshed later.
   */
  async restore(): Promise<void> {
    const stored = await this.storage.load();
    if (stored === null) {
      this.statusSignal.set('anonymous');
      return;
    }
    this.informDevelopmentBackend(stored.user.id);
    await this.establish(stored, false);
    if (this.isExpired(stored)) {
      // Do not block startup on the network; a failed refresh only signs out on 401.
      void this.refreshAccessToken();
    }
  }

  async signIn(request: SignInRequest): Promise<User> {
    const response = await this.backend.login({ ...request, email: request.email.trim() });
    await this.establish(response, true);
    return response.user;
  }

  async register(request: RegisterRequest): Promise<User> {
    const response = await this.backend.register(request);
    await this.establish(response, true);
    return response.user;
  }

  forgotPassword(email: string): Promise<void> {
    return this.backend.forgotPassword(email.trim());
  }

  resetPassword(request: ResetPasswordRequest): Promise<void> {
    return this.backend.resetPassword(request);
  }

  async updateProfile(changes: Partial<Pick<User, 'displayName' | 'timeZone' | 'avatarUrl'>>): Promise<User> {
    const current = this.session();
    if (current === null) {
      throw new ApiError(401, 'Please sign in again.');
    }
    const user = await this.backend.updateProfile(changes);
    const next = { ...current, user };
    this.session.set(next);
    await this.storage.save(next);
    return user;
  }

  /** Signs out and removes this account's data from the device. */
  async signOut(): Promise<void> {
    const current = this.session();
    if (current !== null) {
      try {
        await this.backend.logout(current.tokens.refreshToken);
      } catch {
        // Logging out locally must succeed even when the server is unreachable.
      }
      await this.localDb.destroy(current.user.id);
    }
    await this.clearSession();
  }

  /** Deletes the account on the server, then everything stored locally. */
  async deleteAccount(): Promise<void> {
    const current = this.session();
    await this.backend.deleteAccount();
    if (current !== null) {
      await this.localDb.destroy(current.user.id);
    }
    await this.clearSession();
  }

  /** Current access token, refreshing it first if it is about to expire. */
  async accessToken(): Promise<string | null> {
    const current = this.session();
    if (current === null) {
      return null;
    }
    return this.isExpired(current) ? this.refreshAccessToken() : current.tokens.accessToken;
  }

  /**
   * Single-flight token refresh: concurrent callers share one request.
   * Signs the user out only when the server explicitly rejects the refresh token.
   */
  refreshAccessToken(): Promise<string | null> {
    this.refreshInFlight ??= this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  /** Called when the server rejects our credentials outright. */
  async handleSessionExpired(): Promise<void> {
    this.localDb.close();
    await this.clearSession();
  }

  private async doRefresh(): Promise<string | null> {
    const current = this.session();
    if (current === null) {
      return null;
    }
    try {
      const response = await this.backend.refresh(current.tokens.refreshToken);
      await this.establish(response, true);
      return response.tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        await this.handleSessionExpired();
      }
      return null;
    }
  }

  private async establish(session: AuthResponse | AuthSession, persist: boolean): Promise<void> {
    await this.localDb.open(session.user.id);
    const next: AuthSession = { user: session.user, tokens: session.tokens };
    this.session.set(next);
    if (persist) {
      await this.storage.save(next);
    }
    this.statusSignal.set('authenticated');
  }

  private async clearSession(): Promise<void> {
    this.session.set(null);
    this.informDevelopmentBackend(null);
    await this.storage.clear();
    this.statusSignal.set('anonymous');
  }

  private isExpired(session: AuthSession): boolean {
    return Date.parse(session.tokens.accessTokenExpiresAt) - REFRESH_MARGIN_MS <= Date.now();
  }

  private informDevelopmentBackend(userId: string | null): void {
    if (this.backend instanceof DevelopmentAuthBackend) {
      this.backend.setCurrentUser(userId);
    }
  }
}
