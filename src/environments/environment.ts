import { AppEnvironment } from '../app/core/configuration/app-environment';

/**
 * Production configuration.
 *
 * `apiBaseUrl` must be set to the deployed HabitFlow/Routiva backend
 * (including the /api/v1 prefix) before a release build. If it is empty the
 * app shows a configuration error instead of silently falling back to
 * development data.
 */
export const environment: AppEnvironment = {
  production: true,
  backendMode: 'remote',
  apiBaseUrl: '',
  requestTimeoutMs: 15_000,
};
