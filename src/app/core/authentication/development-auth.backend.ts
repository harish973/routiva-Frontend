import { Injectable } from '@angular/core';
import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { ApiError, AuthResponse } from '../../data-access/api/api-contracts';
import { AuthTokens, RegisterRequest, ResetPasswordRequest, SignInRequest, User } from '../../models/user/user.model';
import { AuthBackend } from './auth-backend';

/**
 * DEVELOPMENT ONLY. An on-device stand-in for the auth API, used when
 * `backendMode` is `development`. Nothing leaves the device and the UI is
 * badged "Development mode". A production build refuses to start with it.
 *
 * Passwords are never stored: a PBKDF2 hash with a random salt is kept so the
 * sign-in flow can be exercised realistically.
 */
interface DevAccount {
  readonly user: User;
  readonly salt: string;
  readonly passwordHash: string;
}

interface DevAccountsSchema extends DBSchema {
  accounts: { key: string; value: DevAccount; indexes: { 'by-email': string } };
  sessions: { key: string; value: { userId: string } };
}

const SESSION_HOURS = 12;

@Injectable({ providedIn: 'root' })
export class DevelopmentAuthBackend implements AuthBackend {
  readonly kind = 'development' as const;
  private dbPromise: Promise<IDBPDatabase<DevAccountsSchema>> | null = null;
  private currentUserId: string | null = null;

  async register(request: RegisterRequest): Promise<AuthResponse> {
    const db = await this.db();
    const email = request.email.trim().toLowerCase();
    if ((await db.getFromIndex('accounts', 'by-email', email)) !== undefined) {
      throw new ApiError(409, 'An account with this email already exists.');
    }
    const salt = randomToken(16);
    const user: User = {
      id: crypto.randomUUID(),
      email,
      displayName: request.displayName.trim(),
      timeZone: request.timeZone,
      createdAt: new Date().toISOString(),
      premium: false,
    };
    await db.put('accounts', { user, salt, passwordHash: await hashPassword(request.password, salt) });
    return this.issueSession(user);
  }

  async login(request: SignInRequest): Promise<AuthResponse> {
    const db = await this.db();
    const account = await db.getFromIndex('accounts', 'by-email', request.email.trim().toLowerCase());
    if (account === undefined || (await hashPassword(request.password, account.salt)) !== account.passwordHash) {
      throw new ApiError(401, 'The email or password is incorrect.');
    }
    return this.issueSession(account.user);
  }

  async refresh(refreshToken: string): Promise<AuthResponse> {
    const db = await this.db();
    const session = await db.get('sessions', refreshToken);
    const account = session ? await db.get('accounts', session.userId) : undefined;
    if (account === undefined) {
      throw new ApiError(401, 'Your session has expired. Please sign in again.');
    }
    await db.delete('sessions', refreshToken);
    return this.issueSession(account.user);
  }

  async logout(refreshToken: string): Promise<void> {
    await (await this.db()).delete('sessions', refreshToken);
    this.currentUserId = null;
  }

  async forgotPassword(): Promise<void> {
    // The real backend emails a reset link. Nothing is sent in development mode.
  }

  async resetPassword(request: ResetPasswordRequest): Promise<void> {
    void request;
    throw new ApiError(501, 'Password reset links need the real backend.');
  }

  async currentUser(): Promise<User> {
    return (await this.requireAccount()).user;
  }

  async updateProfile(changes: Partial<Pick<User, 'displayName' | 'timeZone' | 'avatarUrl'>>): Promise<User> {
    const account = await this.requireAccount();
    const user: User = { ...account.user, ...changes };
    await (await this.db()).put('accounts', { ...account, user });
    return user;
  }

  async deleteAccount(): Promise<void> {
    const account = await this.requireAccount();
    await (await this.db()).delete('accounts', account.user.id);
    this.currentUserId = null;
  }

  /** Lets AuthService tell the adapter who is signed in after a session restore. */
  setCurrentUser(userId: string | null): void {
    this.currentUserId = userId;
  }

  private async issueSession(user: User): Promise<AuthResponse> {
    const tokens: AuthTokens = {
      accessToken: `dev-access-${randomToken(24)}`,
      refreshToken: `dev-refresh-${randomToken(24)}`,
      accessTokenExpiresAt: new Date(Date.now() + SESSION_HOURS * 3_600_000).toISOString(),
    };
    await (await this.db()).put('sessions', { userId: user.id }, tokens.refreshToken);
    this.currentUserId = user.id;
    return { user, tokens };
  }

  private async requireAccount(): Promise<DevAccount> {
    const account = this.currentUserId ? await (await this.db()).get('accounts', this.currentUserId) : undefined;
    if (account === undefined) {
      throw new ApiError(401, 'Your session has expired. Please sign in again.');
    }
    return account;
  }

  private db(): Promise<IDBPDatabase<DevAccountsSchema>> {
    this.dbPromise ??= openDB<DevAccountsSchema>('routiva-dev-accounts', 1, {
      upgrade(database) {
        const accounts = database.createObjectStore('accounts', { keyPath: 'user.id' });
        accounts.createIndex('by-email', 'user.email', { unique: true });
        database.createObjectStore('sessions');
      },
    });
    return this.dbPromise;
  }
}

function randomToken(bytes: number): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 210_000 },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (value) => value.toString(16).padStart(2, '0')).join('');
}
