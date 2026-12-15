import { InjectionToken } from '@angular/core';

export type BackendMode = 'remote' | 'development';

export interface AppEnvironment {
  readonly production: boolean;
  /**
   * `remote`: talk to the backend at `apiBaseUrl`.
   * `development`: use the on-device development adapter; no network calls.
   */
  readonly backendMode: BackendMode;
  readonly apiBaseUrl: string;
  readonly requestTimeoutMs: number;
}

export const APP_ENVIRONMENT = new InjectionToken<AppEnvironment>('APP_ENVIRONMENT');

/** Returns a problem description, or null when the configuration is usable. */
export function configurationProblem(environment: AppEnvironment): string | null {
  if (environment.backendMode === 'remote' && environment.apiBaseUrl.trim() === '') {
    return 'The server address is not configured for this build.';
  }
  if (environment.backendMode === 'development' && environment.production) {
    return 'A production build cannot use the development data adapter.';
  }
  return null;
}
