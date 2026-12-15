import { InjectionToken } from '@angular/core';
import { AuthResponse } from '../../data-access/api/api-contracts';
import { RegisterRequest, ResetPasswordRequest, SignInRequest, User } from '../../models/user/user.model';

/**
 * What the auth layer needs from a backend. Implemented by the real REST API
 * and by the isolated on-device development adapter.
 */
export interface AuthBackend {
  readonly kind: 'remote' | 'development';
  register(request: RegisterRequest): Promise<AuthResponse>;
  login(request: SignInRequest): Promise<AuthResponse>;
  refresh(refreshToken: string): Promise<AuthResponse>;
  logout(refreshToken: string): Promise<void>;
  forgotPassword(email: string): Promise<void>;
  resetPassword(request: ResetPasswordRequest): Promise<void>;
  currentUser(): Promise<User>;
  updateProfile(changes: Partial<Pick<User, 'displayName' | 'timeZone' | 'avatarUrl'>>): Promise<User>;
  deleteAccount(): Promise<void>;
}

export const AUTH_BACKEND = new InjectionToken<AuthBackend>('AUTH_BACKEND');
