import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PlatformsOverview } from '../models/platform.model';

@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/platforms`;
  private readonly authUrl = `${environment.apiUrl}/auth`;

  getPlatforms(): Observable<PlatformsOverview> {
    return this.http
      .get<ApiResponse<PlatformsOverview>>(this.baseUrl)
      .pipe(map((res) => res.data));
  }

  getSteamAuthUrl(): Observable<string> {
    return this.http
      .get<ApiResponse<{ url: string }>>(`${this.authUrl}/steam`)
      .pipe(map((res) => res.data.url));
  }

  syncSteamLibrary(): Observable<{
    status: string;
    gamesImported: number;
    gamesUpdated: number;
    totalSteamGames?: number;
    warning?: string;
  }> {
    return this.http
      .post<
        ApiResponse<{
          status: string;
          gamesImported: number;
          gamesUpdated: number;
          totalSteamGames?: number;
          warning?: string;
        }>
      >(`${this.baseUrl}/steam/sync`, {})
      .pipe(map((res) => res.data));
  }

  disconnectSteam(): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.baseUrl}/steam`)
      .pipe(map(() => undefined));
  }
}
