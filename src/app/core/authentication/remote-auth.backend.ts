import { Injectable, inject } from '@angular/core';
import { AuthApi } from '../../data-access/api/auth.api';
import { AuthResponse } from '../../data-access/api/api-contracts';
import { RegisterRequest, ResetPasswordRequest, SignInRequest, User } from '../../models/user/user.model';
import { AuthBackend } from './auth-backend';

@Injectable({ providedIn: 'root' })
export class RemoteAuthBackend implements AuthBackend {
  readonly kind = 'remote' as const;
  private readonly api = inject(AuthApi);

  register(request: RegisterRequest): Promise<AuthResponse> {
    return this.api.register(request);
  }

  login(request: SignInRequest): Promise<AuthResponse> {
    return this.api.login(request);
  }

  refresh(refreshToken: string): Promise<AuthResponse> {
    return this.api.refresh(refreshToken);
  }

  logout(refreshToken: string): Promise<void> {
    return this.api.logout(refreshToken);
  }

  forgotPassword(email: string): Promise<void> {
    return this.api.forgotPassword({ email });
  }

  resetPassword(request: ResetPasswordRequest): Promise<void> {
    return this.api.resetPassword(request);
  }

  currentUser(): Promise<User> {
    return this.api.currentUser();
  }

  updateProfile(changes: Partial<Pick<User, 'displayName' | 'timeZone' | 'avatarUrl'>>): Promise<User> {
    return this.api.updateProfile(changes);
  }

  deleteAccount(): Promise<void> {
    return this.api.deleteAccount();
  }
}
