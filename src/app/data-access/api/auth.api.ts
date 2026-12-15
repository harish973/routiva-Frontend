import { Injectable, inject } from '@angular/core';
import { RegisterRequest, ResetPasswordRequest, SignInRequest, User } from '../../models/user/user.model';
import { ApiClient } from './api-client.service';
import { AuthResponse, ForgotPasswordRequest } from './api-contracts';

/** Authentication endpoints. Passwords are only ever sent over HTTPS to these endpoints, never stored. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly api = inject(ApiClient);

  register(request: RegisterRequest): Promise<AuthResponse> {
    return this.api.post('auth/register', request);
  }

  login(request: SignInRequest): Promise<AuthResponse> {
    return this.api.post('auth/login', request);
  }

  refresh(refreshToken: string): Promise<AuthResponse> {
    return this.api.post('auth/refresh', { refreshToken });
  }

  logout(refreshToken: string): Promise<void> {
    return this.api.post('auth/logout', { refreshToken });
  }

  forgotPassword(request: ForgotPasswordRequest): Promise<void> {
    return this.api.post('auth/forgot-password', request);
  }

  resetPassword(request: ResetPasswordRequest): Promise<void> {
    return this.api.post('auth/reset-password', request);
  }

  currentUser(): Promise<User> {
    return this.api.get('auth/me');
  }

  updateProfile(changes: Partial<Pick<User, 'displayName' | 'timeZone' | 'avatarUrl'>>): Promise<User> {
    return this.api.patch('auth/me', changes);
  }

  deleteAccount(): Promise<void> {
    return this.api.delete('auth/me');
  }
}
