import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { PricingDiagnostics } from '../models/pricing.model';

@Injectable({ providedIn: 'root' })
export class PricingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/prices`;

  getGamePrices(gameId: string, currency = 'USD', refresh = false): Observable<unknown> {
    const params = new HttpParams()
      .set('currency', currency)
      .set('refresh', String(refresh));
    return this.http
      .get<ApiResponse<unknown>>(`${this.baseUrl}/${gameId}`, { params })
      .pipe(map((res) => res.data));
  }

  getCurrencyInfo(to = 'USD'): Observable<{
    conversion: {
      targetCurrency: string;
      effectiveCurrency: string;
      rate: number;
      isEstimate: boolean;
      conversionSource: string;
      unavailableReason?: string;
    };
    supportedCurrencies: Record<string, string>;
  }> {
    const params = new HttpParams().set('to', to);
    return this.http
      .get<
        ApiResponse<{
          conversion: {
            targetCurrency: string;
            effectiveCurrency: string;
            rate: number;
            isEstimate: boolean;
            conversionSource: string;
            unavailableReason?: string;
          };
          supportedCurrencies: Record<string, string>;
        }>
      >(`${this.baseUrl}/currency`, { params })
      .pipe(map((res) => res.data));
  }

  getDiagnostics(): Observable<PricingDiagnostics> {
    return this.http
      .get<ApiResponse<PricingDiagnostics>>(`${this.baseUrl}/diagnostics`)
      .pipe(map((res) => res.data));
  }

  refreshAll(): Observable<{ queued: number }> {
    return this.http
      .post<ApiResponse<{ queued: number }>>(`${this.baseUrl}/refresh-all`, {})
      .pipe(map((res) => res.data));
  }
}
