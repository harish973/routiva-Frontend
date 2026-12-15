import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { ApiClient } from '../../data-access/api/api-client.service';
import { AuthService } from '../authentication/auth.service';

const PUBLIC_AUTH_PATHS = ['auth/login', 'auth/register', 'auth/refresh', 'auth/forgot-password', 'auth/reset-password'];

/**
 * Adds the bearer token to API requests. On a 401 it refreshes the token once
 * and retries; if the refresh is rejected the user is sent to sign in.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const api = inject(ApiClient);
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!api.isApiUrl(request.url) || PUBLIC_AUTH_PATHS.some((path) => request.url.includes(path))) {
    return next(request);
  }

  const withToken = (token: string | null): HttpRequest<unknown> =>
    token === null ? request : request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return from(auth.accessToken()).pipe(
    switchMap((token) => next(withToken(token))),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return from(auth.refreshAccessToken()).pipe(
        switchMap((token) => {
          if (token === null) {
            void router.navigateByUrl('/auth/sign-in');
            return throwError(() => error);
          }
          return next(withToken(token));
        }),
      );
    }),
  );
};
