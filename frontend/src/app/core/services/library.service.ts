import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { DuplicatesResponse, EpicPreviewItem, LibraryResponse } from '../models/library.model';

@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/library`;

  getLibrary(filters: {
    search?: string;
    platform?: string;
    genre?: string;
    ownershipType?: string;
    playedStatus?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    pageSize?: number;
  }): Observable<LibraryResponse> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== null && v !== '') {
        params = params.set(k, String(v));
      }
    }
    return this.http
      .get<ApiResponse<LibraryResponse>>(this.baseUrl, { params })
      .pipe(map((res) => res.data));
  }

  addManualGame(payload: {
    title: string;
    platform: 'steam' | 'epic';
    ownershipType: string;
    playtimeMinutes?: number | null;
    installationStatus?: string;
    purchasePrice?: number | null;
    purchaseCurrency?: string | null;
    acquiredAt?: string | null;
    genres?: string[];
  }): Observable<{ action: string; gameId: string }> {
    return this.http
      .post<ApiResponse<{ action: string; gameId: string }>>(`${this.baseUrl}/manual`, payload)
      .pipe(map((res) => res.data));
  }

  previewEpicImport(file: File): Observable<{
    totalParsed: number;
    needsReviewCount: number;
    items: EpicPreviewItem[];
  }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http
      .post<
        ApiResponse<{
          totalParsed: number;
          needsReviewCount: number;
          items: EpicPreviewItem[];
        }>
      >(`${this.baseUrl}/import/epic/preview`, formData)
      .pipe(map((res) => res.data));
  }

  confirmEpicImport(
    items: Array<{
      externalId?: string;
      title: string;
      playtimeMinutes?: number | null;
      ownershipType: string;
      acquiredAt?: string | null;
      matchedGameId?: string | null;
    }>
  ): Observable<{ imported: number; updated: number; totalProcessed: number }> {
    return this.http
      .post<ApiResponse<{ imported: number; updated: number; totalProcessed: number }>>(
        `${this.baseUrl}/import/epic`,
        { items }
      )
      .pipe(map((res) => res.data));
  }

  updateLibraryGame(
    gameId: string,
    payload: {
      platformId?: number;
      ownershipType?: string;
      playtimeMinutes?: number | null;
      installationStatus?: string;
      purchasePrice?: number | null;
      purchaseCurrency?: string | null;
    }
  ): Observable<unknown> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.baseUrl}/${gameId}`, payload)
      .pipe(map((res) => res.data));
  }

  removeGamePlatform(gameId: string, platformId: number): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.baseUrl}/${gameId}/${platformId}`)
      .pipe(map(() => undefined));
  }

  getDuplicates(): Observable<DuplicatesResponse> {
    return this.http
      .get<ApiResponse<DuplicatesResponse>>(`${this.baseUrl}/duplicates`)
      .pipe(map((res) => res.data));
  }

  resolveDuplicate(payload: {
    sourceGameId: string;
    targetGameId: string;
    action: 'merge' | 'dismiss';
  }): Observable<unknown> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.baseUrl}/duplicates/resolve`, payload)
      .pipe(map((res) => res.data));
  }
}
