import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BacklogAnalytics,
  GenreAnalytics,
  OverviewAnalytics,
  PlatformAnalytics,
  PlaytimeAnalytics,
  ValuationAnalytics,
} from '../models/analytics.model';
import { ApiResponse } from '../models/api-response.model';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/analytics`;

  getOverview(): Observable<OverviewAnalytics> {
    return this.http
      .get<ApiResponse<OverviewAnalytics>>(`${this.baseUrl}/overview`)
      .pipe(map((res) => res.data));
  }

  getPlaytime(): Observable<PlaytimeAnalytics> {
    return this.http
      .get<ApiResponse<PlaytimeAnalytics>>(`${this.baseUrl}/playtime`)
      .pipe(map((res) => res.data));
  }

  getGenres(): Observable<GenreAnalytics> {
    return this.http
      .get<ApiResponse<GenreAnalytics>>(`${this.baseUrl}/genres`)
      .pipe(map((res) => res.data));
  }

  getPlatforms(): Observable<PlatformAnalytics> {
    return this.http
      .get<ApiResponse<PlatformAnalytics>>(`${this.baseUrl}/platforms`)
      .pipe(map((res) => res.data));
  }

  getBacklog(): Observable<BacklogAnalytics> {
    return this.http
      .get<ApiResponse<BacklogAnalytics>>(`${this.baseUrl}/backlog`)
      .pipe(map((res) => res.data));
  }

  getValue(currency?: string): Observable<ValuationAnalytics> {
    let params = new HttpParams();
    if (currency) params = params.set('currency', currency);
    return this.http
      .get<ApiResponse<ValuationAnalytics>>(`${this.baseUrl}/value`, { params })
      .pipe(map((res) => res.data));
  }
}
