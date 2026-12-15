import { TestBed } from '@angular/core/testing';
import { ApiError, AuthResponse } from '../../data-access/api/api-contracts';
import { LocalDatabaseService } from '../../data-access/local-storage/local-database.service';
import { AUTH_BACKEND, AuthBackend } from './auth-backend';
import { AuthService } from './auth.service';
import { SessionStorageService } from './session-storage.service';

function response(expiresInMs: number, suffix = '1'): AuthResponse {
  return {
    user: { id: 'user-1', email: 'sam@example.com', displayName: 'Sam', timeZone: 'UTC', createdAt: '2026-01-01T00:00:00Z', premium: false },
    tokens: {
      accessToken: `access-${suffix}`,
      refreshToken: `refresh-${suffix}`,
      accessTokenExpiresAt: new Date(Date.now() + expiresInMs).toISOString(),
    },
  };
}

describe('AuthService', () => {
  let backend: { [K in keyof AuthBackend]: K extends 'kind' ? 'remote' : ReturnType<typeof vi.fn> };
  let auth: AuthService;
  let storage: SessionStorageService;

  beforeEach(async () => {
    backend = {
      kind: 'remote',
      register: vi.fn(),
      login: vi.fn(),
      refresh: vi.fn(),
      logout: vi.fn(async () => undefined),
      forgotPassword: vi.fn(),
      resetPassword: vi.fn(),
      currentUser: vi.fn(),
      updateProfile: vi.fn(),
      deleteAccount: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({ providers: [{ provide: AUTH_BACKEND, useValue: backend }] });
    auth = TestBed.inject(AuthService);
    storage = TestBed.inject(SessionStorageService);
    await storage.clear();
  });

  afterEach(async () => {
    await TestBed.inject(LocalDatabaseService).destroy('user-1');
  });

  it('signs in with valid credentials and persists the session, never the password', async () => {
    backend.login.mockResolvedValue(response(3_600_000));
    await auth.signIn({ email: ' sam@example.com ', password: 'correct horse' });

    expect(backend.login).toHaveBeenCalledWith({ email: 'sam@example.com', password: 'correct horse' });
    expect(auth.isAuthenticated()).toBe(true);
    const stored = JSON.stringify(await storage.load());
    expect(stored).toContain('refresh-1');
    expect(stored).not.toContain('correct horse');
  });

  it('stays signed out after invalid credentials', async () => {
    backend.login.mockRejectedValue(new ApiError(401, 'The email or password is incorrect.'));
    await expect(auth.signIn({ email: 'sam@example.com', password: 'wrong' })).rejects.toThrow('incorrect');
    expect(auth.isAuthenticated()).toBe(false);
    expect(await storage.load()).toBeNull();
  });

  it('refreshes an expired access token before using it', async () => {
    backend.login.mockResolvedValue(response(-1000));
    backend.refresh.mockResolvedValue(response(3_600_000, '2'));
    await auth.signIn({ email: 'sam@example.com', password: 'x' });

    expect(await auth.accessToken()).toBe('access-2');
    expect(backend.refresh).toHaveBeenCalledWith('refresh-1');
  });

  it('shares one refresh request between concurrent callers', async () => {
    backend.login.mockResolvedValue(response(-1000));
    backend.refresh.mockResolvedValue(response(3_600_000, '2'));
    await auth.signIn({ email: 'sam@example.com', password: 'x' });

    await Promise.all([auth.accessToken(), auth.accessToken(), auth.accessToken()]);
    expect(backend.refresh).toHaveBeenCalledTimes(1);
  });

  it('signs out when the server rejects the refresh token', async () => {
    backend.login.mockResolvedValue(response(-1000));
    backend.refresh.mockRejectedValue(new ApiError(401, 'expired'));
    await auth.signIn({ email: 'sam@example.com', password: 'x' });

    expect(await auth.accessToken()).toBeNull();
    expect(auth.status()).toBe('anonymous');
  });

  it('keeps the session when a refresh fails only because the device is offline', async () => {
    backend.login.mockResolvedValue(response(-1000));
    backend.refresh.mockRejectedValue(new ApiError(0, 'offline'));
    await auth.signIn({ email: 'sam@example.com', password: 'x' });

    await auth.refreshAccessToken();
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('restores the cached session at startup without the network', async () => {
    await storage.save(response(3_600_000));
    await auth.restore();
    expect(auth.user()?.email).toBe('sam@example.com');
    expect(backend.currentUser).not.toHaveBeenCalled();
  });

  it('logs out locally even if the server cannot be reached', async () => {
    backend.login.mockResolvedValue(response(3_600_000));
    backend.logout.mockRejectedValue(new ApiError(0, 'offline'));
    await auth.signIn({ email: 'sam@example.com', password: 'x' });
    await auth.signOut();

    expect(auth.isAuthenticated()).toBe(false);
    expect(await storage.load()).toBeNull();
  });
});
