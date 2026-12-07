import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { User } from '../models/user.model';

const TOKEN_STORAGE_KEY = 'gamevault.auth.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  private readonly userSignal = signal<User | null>(null);

  readonly currentUser = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal() && this.userSignal()));

  getToken(): string | null {
    return this.tokenSignal();
  }

  register(payload: { username: string; email: string; password: string }): Observable<User> {
    return this.http
      .post<ApiResponse<{ user: User; token: string }>>(`${this.baseUrl}/register`, payload)
      .pipe(
        tap((res) => this.applySession(res.data.token, res.data.user)),
        map((res) => res.data.user)
      );
  }

  login(payload: { email: string; password: string }): Observable<User> {
    return this.http
      .post<ApiResponse<{ user: User; token: string }>>(`${this.baseUrl}/login`, payload)
      .pipe(
        tap((res) => this.applySession(res.data.token, res.data.user)),
        map((res) => res.data.user)
      );
  }

  refreshMe(): Observable<User> {
    return this.http.get<ApiResponse<{ user: User }>>(`${this.baseUrl}/me`).pipe(
      tap((res) => this.userSignal.set(res.data.user)),
      map((res) => res.data.user)
    );
  }

  /** Restores a persisted session on application startup. */
  restoreSession(): Observable<void> {
    if (!this.tokenSignal()) return of(void 0);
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
    if (this.tokenSignal()) {
      this.http.post(`${this.baseUrl}/logout`, {}).subscribe({
        error: (err) => console.warn('[GameVault] Logout request failed.', err),
      });
    }
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  clearSession(): void {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    this.removeStoredToken();
  }

  private applySession(token: string, user: User): void {
    this.tokenSignal.set(token);
    this.userSignal.set(user);
    this.storeToken(token);
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch (err) {
      console.warn('[GameVault] Could not read the persisted auth token.', err);
      return null;
    }
  }

  private storeToken(token: string): void {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } catch (err) {
      console.warn('[GameVault] Could not persist the auth token.', err);
    }
  }

  private removeStoredToken(): void {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch (err) {
      console.warn('[GameVault] Could not clear the persisted auth token.', err);
    }
  }
}
