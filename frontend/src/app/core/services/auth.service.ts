import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { User } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  private readonly userSignal = signal<User | null>(null);

  readonly currentUser = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.userSignal() !== null);

  register(payload: { username: string; email: string; password: string }): Observable<User> {
    return this.http
      .post<ApiResponse<{ user: User }>>(`${this.baseUrl}/register`, payload)
      .pipe(
        tap((res) => this.userSignal.set(res.data.user)),
        map((res) => res.data.user)
      );
  }

  login(payload: { email: string; password: string }): Observable<User> {
    return this.http.post<ApiResponse<{ user: User }>>(`${this.baseUrl}/login`, payload).pipe(
      tap((res) => this.userSignal.set(res.data.user)),
      map((res) => res.data.user)
    );
  }

  refreshMe(): Observable<User> {
    return this.http.get<ApiResponse<{ user: User }>>(`${this.baseUrl}/me`).pipe(
      tap((res) => this.userSignal.set(res.data.user)),
      map((res) => res.data.user)
    );
  }

  /** Restores a persisted cookie session on application startup. */
  restoreSession(): Observable<void> {
    // The session cookie is HttpOnly, but the CSRF cookie is set alongside it
    // and is readable. Without it there is nothing to restore, so skip the
    // request entirely (avoids a guaranteed 401 for anonymous visitors).
    const hasSessionHint = document.cookie
      .split('; ')
      .some((cookie) => cookie.startsWith('gv_csrf='));
    if (!hasSessionHint) return of(void 0);

    return this.refreshMe().pipe(
      map(() => void 0),
      catchError(() => {
        this.clearSession();
        return of(void 0);
      })
    );
  }

  setCurrentUser(user: User): void {
    this.userSignal.set(user);
  }

  logout(): void {
    this.http.post(`${this.baseUrl}/logout`, {}).subscribe({
      next: () => this.finishLogout(),
      error: (err) => {
        console.warn('[GameVault] Logout request failed; clearing the local session anyway.', err);
        this.finishLogout();
      },
    });
  }

  clearSession(): void {
    this.userSignal.set(null);
  }

  private finishLogout(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }
}
