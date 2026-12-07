import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { User, UserStatistics } from '../models/user.model';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = `${environment.apiUrl}/users`;

  getProfile(): Observable<User> {
    return this.http.get<ApiResponse<{ user: User }>>(`${this.baseUrl}/me`).pipe(
      tap((res) => this.auth.setCurrentUser(res.data.user)),
      map((res) => res.data.user)
    );
  }

  updateProfile(payload: {
    username?: string;
    avatarUrl?: string | null;
    preferredCurrency?: string;
    profileVisibility?: 'private' | 'public';
  }): Observable<User> {
    return this.http.put<ApiResponse<{ user: User }>>(`${this.baseUrl}/me`, payload).pipe(
      tap((res) => this.auth.setCurrentUser(res.data.user)),
      map((res) => res.data.user)
    );
  }

  deleteAccount(): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${this.baseUrl}/me`).pipe(
      tap(() => this.auth.clearSession()),
      map(() => undefined)
    );
  }

  getStatistics(): Observable<UserStatistics> {
    return this.http
      .get<ApiResponse<UserStatistics>>(`${this.baseUrl}/me/statistics`)
      .pipe(map((res) => res.data));
  }

  changePassword(payload: { currentPassword: string; newPassword: string }): Observable<void> {
    return this.http
      .put<ApiResponse<null>>(`${this.baseUrl}/me/password`, payload)
      .pipe(map(() => undefined));
  }
}
