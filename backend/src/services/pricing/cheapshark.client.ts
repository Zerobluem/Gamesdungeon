import axios from 'axios';
import { USER_AGENT } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { RequestThrottler } from '../../utils/throttle.js';

export interface CheapSharkDealResult {
  title: string;
  store: string;
  currentPrice: number;
  originalPrice: number;
  discountPercentage: number;
  priceUrl: string;
}

const STORE_NAMES: Record<string, string> = {
  '1': 'Steam',
  '25': 'Epic Games Store',
  '7': 'GOG',
  '11': 'Humble Store',
};

export class CheapSharkClient {
  private readonly throttler = new RequestThrottler(env.CHEAPSHARK_MIN_INTERVAL_MS);

  async findDealsByTitle(title: string): Promise<CheapSharkDealResult[]> {
    if (!title.trim()) return [];
    // Errors are intentionally not swallowed: callers decide whether a
    // provider failure should be retried or surfaced in diagnostics.
    const res = await this.throttler.schedule(() =>
      axios.get(`${env.CHEAPSHARK_API_BASE_URL}/deals`, {
        params: {
          title: title.trim(),
          storeID: '1,25',
          pageSize: 8,
          exact: 0,
        },
        headers: { 'User-Agent': USER_AGENT },
        timeout: 8000,
      })
    );

    if (!Array.isArray(res.data)) return [];

    // Return every candidate: the provider scores titles and rejects
    // ambiguous matches, so no deal may be discarded here by store.
    return (res.data as Array<Record<string, unknown>>)
      .map((item) => {
        const storeId = String(item.storeID || '1');
        const storeName = STORE_NAMES[storeId] || `Store #${storeId}`;
        const salePrice = Number(item.salePrice ?? 0);
        const normalPrice = Number(item.normalPrice ?? salePrice);
        const savings = Math.round(Number(item.savings ?? 0));
        const dealId = String(item.dealID || '');
        return {
          title: String(item.title || ''),
          store: storeName,
          currentPrice: Number(salePrice.toFixed(2)),
          originalPrice: Number(normalPrice.toFixed(2)),
          discountPercentage: Math.max(0, Math.min(100, savings)),
          priceUrl: dealId
            ? `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(dealId)}`
            : 'https://www.cheapshark.com/',
        };
      })
      .filter((deal) => deal.title);
  }
}
