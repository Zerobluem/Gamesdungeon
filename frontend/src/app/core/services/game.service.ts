import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { GameDetailResponse, GameDto } from '../models/game.model';

@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/games`;

  searchGames(query: string): Observable<{
    local: GameDto[];
    external: Array<{ rawgId: number; title: string; coverImage: string | null; genres: string[] }>;
    rawgConfigured: boolean;
  }> {
    const params = new HttpParams().set('q', query);
    return this.http
      .get<
        ApiResponse<{
          local: GameDto[];
          external: Array<{
            rawgId: number;
            title: string;
            coverImage: string | null;
            genres: string[];
          }>;
          rawgConfigured: boolean;
        }>
      >(`${this.baseUrl}/search`, { params })
      .pipe(map((res) => res.data));
  }

  getGameDetails(gameId: string): Observable<GameDetailResponse> {
    return this.http
      .get<ApiResponse<GameDetailResponse>>(`${this.baseUrl}/${gameId}`)
      .pipe(map((res) => res.data));
  }

  updateGameMetadata(
    gameId: string,
    payload: {
      title?: string;
      description?: string | null;
      coverImage?: string | null;
      releaseDate?: string | null;
      developer?: string | null;
      publisher?: string | null;
      genres?: string[];
    }
  ): Observable<GameDto> {
    return this.http
      .put<ApiResponse<{ game: GameDto }>>(`${this.baseUrl}/${gameId}`, payload)
      .pipe(map((res) => res.data.game));
  }
}
