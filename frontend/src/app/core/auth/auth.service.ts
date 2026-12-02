import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, firstValueFrom, map, Observable, of, shareReplay, tap } from 'rxjs';
import { AuthResponse, User } from '../models';

const AUTH_URL = '/api/v1/auth';

/**
 * Holds the session. The access token lives only in memory (never localStorage → not stealable via XSS);
 * the refresh token is an httpOnly cookie the browser sends to /api/v1/auth/refresh automatically.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUser = signal<User | null>(null);
  private accessToken: string | null = null;
  private refreshInFlight$: Observable<string> | null = null;

  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  token(): string | null {
    return this.accessToken;
  }

  login(email: string, password: string): Observable<User> {
    return this.http
      .post<AuthResponse>(`${AUTH_URL}/login`, { email, password }, { withCredentials: true })
      .pipe(
        tap((r) => this.setSession(r)),
        map((r) => r.user),
      );
  }

  register(name: string, email: string, password: string): Observable<User> {
    return this.http
      .post<AuthResponse>(
        `${AUTH_URL}/register`,
        { name, email, password },
        { withCredentials: true },
      )
      .pipe(
        tap((r) => this.setSession(r)),
        map((r) => r.user),
      );
  }

  /** Rotates tokens. Concurrent callers share one request so a burst of 401s triggers a single refresh. */
  refresh(): Observable<string> {
    this.refreshInFlight$ ??= this.http
      .post<AuthResponse>(`${AUTH_URL}/refresh`, {}, { withCredentials: true })
      .pipe(
        tap((r) => this.setSession(r)),
        map((r) => r.accessToken),
        finalize(() => (this.refreshInFlight$ = null)),
        shareReplay(1),
      );
    return this.refreshInFlight$;
  }

  /** Called once on app start: silently restore the session if a valid refresh cookie exists. */
  restoreSession(): Promise<unknown> {
    return firstValueFrom(this.refresh().pipe(catchError(() => of(null))));
  }

  logout(): void {
    this.http
      .post(`${AUTH_URL}/logout`, {}, { withCredentials: true })
      .subscribe({ error: () => undefined });
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  clearSession(): void {
    this.accessToken = null;
    this.currentUser.set(null);
  }

  private setSession(r: AuthResponse): void {
    this.accessToken = r.accessToken;
    this.currentUser.set(r.user);
  }
}
