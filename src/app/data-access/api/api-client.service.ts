import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, firstValueFrom, throwError, timeout } from 'rxjs';
import { APP_ENVIRONMENT } from '../../core/configuration/app-environment';
import { ApiError } from './api-contracts';

export interface RequestOptions {
  readonly params?: Record<string, string>;
  /** Sent as Idempotency-Key so the server can drop retried duplicates. */
  readonly idempotencyKey?: string;
}

/**
 * The single place the app talks HTTP. Feature API services build on this so
 * the base URL, timeouts and error normalisation are defined once.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly environment = inject(APP_ENVIRONMENT);

  get<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.send(this.http.get<T>(this.url(path), this.httpOptions(options)));
  }

  post<T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> {
    return this.send(this.http.post<T>(this.url(path), body, this.httpOptions(options)));
  }

  put<T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> {
    return this.send(this.http.put<T>(this.url(path), body, this.httpOptions(options)));
  }

  patch<T>(path: string, body: unknown, options: RequestOptions = {}): Promise<T> {
    return this.send(this.http.patch<T>(this.url(path), body, this.httpOptions(options)));
  }

  delete<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return this.send(this.http.delete<T>(this.url(path), this.httpOptions(options)));
  }

  isApiUrl(url: string): boolean {
    return this.environment.apiBaseUrl !== '' && url.startsWith(this.environment.apiBaseUrl);
  }

  private url(path: string): string {
    const base = this.environment.apiBaseUrl.replace(/\/+$/, '');
    return `${base}/${path.replace(/^\/+/, '')}`;
  }

  private httpOptions(options: RequestOptions): { headers?: HttpHeaders; params?: HttpParams } {
    let headers = new HttpHeaders();
    if (options.idempotencyKey !== undefined) {
      headers = headers.set('Idempotency-Key', options.idempotencyKey);
    }
    return { headers, params: options.params ? new HttpParams({ fromObject: options.params }) : undefined };
  }

  private send<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(
      request.pipe(
        timeout(this.environment.requestTimeoutMs),
        catchError((error: unknown) => throwError(() => toApiError(error))),
      ),
    );
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;
    const serverMessage =
      typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
        ? body.message
        : null;
    return new ApiError(error.status, serverMessage ?? defaultMessage(error.status), body);
  }
  if (error instanceof Error && error.name === 'TimeoutError') {
    return new ApiError(0, 'The server took too long to respond.');
  }
  return new ApiError(0, 'Could not reach the server.');
}

function defaultMessage(status: number): string {
  if (status === 0) {
    return 'Could not reach the server. Check your connection.';
  }
  if (status === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 403) {
    return 'You do not have permission to do that.';
  }
  if (status === 404) {
    return 'That item no longer exists.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The server had a problem. Please try again later.';
  }
  return 'Something went wrong. Please try again.';
}
