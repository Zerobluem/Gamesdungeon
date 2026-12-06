import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { WishlistResponse } from '../models/wishlist.model';

@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/wishlist`;

  getWishlist(): Observable<WishlistResponse> {
    return this.http
      .get<ApiResponse<WishlistResponse>>(this.baseUrl)
      .pipe(map((res) => res.data));
  }

  addToWishlist(payload: {
    gameId?: string;
    title?: string;
    targetPrice?: number | null;
    currency?: string;
  }): Observable<unknown> {
    return this.http
      .post<ApiResponse<unknown>>(this.baseUrl, payload)
      .pipe(map((res) => res.data));
  }

  updateWishlistItem(
    gameId: string,
    payload: { targetPrice?: number | null; currency?: string }
  ): Observable<unknown> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.baseUrl}/${gameId}`, payload)
      .pipe(map((res) => res.data));
  }

  removeFromWishlist(gameId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.baseUrl}/${gameId}`)
      .pipe(map(() => undefined));
  }
}
