import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { map, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { User } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  private readonly tokenSignal = signal<string | null>(null);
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
        tap((res) => {
          this.tokenSignal.set(res.data.token);
          this.userSignal.set(res.data.user);
        }),
        map((res) => res.data.user)
      );
  }

  login(payload: { email: string; password: string }): Observable<User> {
    return this.http
      .post<ApiResponse<{ user: User; token: string }>>(`${this.baseUrl}/login`, payload)
      .pipe(
        tap((res) => {
          this.tokenSignal.set(res.data.token);
          this.userSignal.set(res.data.user);
        }),
        map((res) => res.data.user)
      );
  }

  refreshMe(): Observable<User> {
    return this.http.get<ApiResponse<{ user: User }>>(`${this.baseUrl}/me`).pipe(
      tap((res) => this.userSignal.set(res.data.user)),
      map((res) => res.data.user)
    );
  }

  setCurrentUser(user: User): void {
    this.userSignal.set(user);
  }

  logout(): void {
    if (this.tokenSignal()) {
      this.http.post(`${this.baseUrl}/logout`, {}).subscribe({ error: () => {} });
    }
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  clearSession(): void {
    this.tokenSignal.set(null);
    this.userSignal.set(null);
  }
}
