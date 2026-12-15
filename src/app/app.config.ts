import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { PreloadAllModules, RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { AUTH_BACKEND } from './core/authentication/auth-backend';
import { DevelopmentAuthBackend } from './core/authentication/development-auth.backend';
import { RemoteAuthBackend } from './core/authentication/remote-auth.backend';
import { APP_ENVIRONMENT, configurationProblem } from './core/configuration/app-environment';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { SessionBootstrapService } from './core/services/session-bootstrap.service';
import { registerAppIcons } from './design-system/icons/register-icons';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Ionic's Angular bindings rely on zone-based change detection.
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideIonicAngular({ mode: 'ios', animated: true }),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideRouter(routes, withComponentInputBinding(), withPreloading(PreloadAllModules)),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: APP_ENVIRONMENT, useValue: environment },
    {
      provide: AUTH_BACKEND,
      useFactory: () =>
        environment.backendMode === 'development' ? inject(DevelopmentAuthBackend) : inject(RemoteAuthBackend),
    },
    provideAppInitializer(() => {
      registerAppIcons();
      if (configurationProblem(environment) !== null) {
        return;
      }
      return inject(SessionBootstrapService).initialise();
    }),
  ],
};
