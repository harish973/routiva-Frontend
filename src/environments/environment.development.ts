import { AppEnvironment } from '../app/core/configuration/app-environment';

/**
 * Development configuration.
 *
 * `backendMode: 'development'` runs the app against the isolated development
 * adapter: accounts and data stay on this device and nothing is sent to a
 * server. The UI shows a "Development mode" badge so this is never mistaken
 * for production data. Switch to `remote` and set `apiBaseUrl` (for example
 * http://localhost:3000/api/v1) to work against a local NestJS backend.
 */
export const environment: AppEnvironment = {
  production: false,
  backendMode: 'development',
  apiBaseUrl: 'http://localhost:3000/api/v1',
  requestTimeoutMs: 15_000,
};
