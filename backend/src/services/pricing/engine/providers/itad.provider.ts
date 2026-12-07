import { env } from '../../../../config/env.js';
import { USER_AGENT } from '../../../../config/constants.js';
import { SlidingWindowRateLimiter } from '../../../../utils/throttle.js';
import {
  axiosGet,
  axiosPost,
  describeHttpError,
  HttpGet,
  HttpPost,
  withProviderRetry,
} from '../http.js';
import { scoreTitleMatch } from '../match-confidence.js';
import { PriceQuote, PricingGame, PricingProvider, ProviderLookupResult } from '../types.js';

interface ItadSearchResult {
  id?: string;
  title?: string;
  type?: string;
}

interface ItadMoney {
  amount?: number;
  currency?: string;
}

interface ItadDeal {
  shop?: { id?: number; name?: string };
  price?: ItadMoney;
  regular?: ItadMoney;
  cut?: number;
  url?: string;
  expiry?: string | null;
}

interface ItadPriceEntry {
  id?: string;
  deals?: ItadDeal[];
}

export class ItadProvider implements PricingProvider {
  readonly name = 'itad' as const;

  constructor(
    private readonly httpGet: HttpGet = axiosGet,
    private readonly httpPost: HttpPost = axiosPost,
    private readonly apiKey: string = env.ITAD_API_KEY,
    private readonly baseUrl = 'https://api.isthereanydeal.com',
    private readonly minConfidence: number = env.PRICING_MIN_CONFIDENCE,
    // ITAD documents 1000 requests per 5 minutes (window-based throttling).
    private readonly limiter: SlidingWindowRateLimiter = new SlidingWindowRateLimiter(
      env.ITAD_RATE_LIMIT_MAX,
      env.ITAD_RATE_LIMIT_WINDOW_MS
    )
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async lookup(game: PricingGame, region: string): Promise<ProviderLookupResult> {
    if (!this.apiKey) {
      return { provider: this.name, status: 'not_configured', quotes: [] };
    }

    try {
      const search = await withProviderRetry(() =>
        this.limiter.schedule(() =>
          this.httpGet(`${this.baseUrl}/games/search/v1`, {
            params: { title: game.title, results: 5, key: this.apiKey },
            headers: { 'User-Agent': USER_AGENT },
            timeout: 10000,
          })
        )
      );

      const candidates = Array.isArray(search.data) ? (search.data as ItadSearchResult[]) : [];
      const games = candidates.filter((c) => c.id && c.title);

      let best: { id: string; title: string; score: number; method: 'normalized_title' | 'fuzzy_title'; reason: string } | null = null;
      for (const candidate of games) {
        const match = scoreTitleMatch(game.title, game.editionTag, candidate.title!);
        if (!best || match.score > best.score) {
          best = {
            id: candidate.id!,
            title: candidate.title!,
            score: match.score,
            method: match.method,
            reason: match.reason,
          };
        }
      }

      if (!best) {
        return { provider: this.name, status: 'no_match', quotes: [], message: 'No ITAD game found.' };
      }

      if (best.score < this.minConfidence) {
        return {
          provider: this.name,
          status: 'needs_review',
          quotes: [],
          candidateTitle: best.title,
          confidence: best.score,
          message: `Low-confidence ITAD match: ${best.reason}`,
        };
      }

      const prices = await withProviderRetry(() =>
        this.limiter.schedule(() =>
          this.httpPost(`${this.baseUrl}/games/prices/v3`, [best!.id], {
            params: { country: region, key: this.apiKey },
            headers: { 'User-Agent': USER_AGENT },
            timeout: 12000,
          })
        )
      );

      const entry = Array.isArray(prices.data) ? (prices.data as ItadPriceEntry[])[0] : undefined;
      const deals = entry?.deals ?? [];

      if (deals.length === 0) {
        const unavailable: PriceQuote = {
          provider: 'itad',
          store: 'IsThereAnyDeal',
          region,
          currency: 'USD',
          currentPrice: 0,
          originalPrice: 0,
          discountPercentage: 0,
          priceUrl: null,
          status: 'unavailable',
          confidence: Number(best.score.toFixed(3)),
          matchMethod: best.method,
          providerGameRef: best.id,
        };
        return {
          provider: this.name,
          status: 'ok',
          quotes: [unavailable],
          candidateTitle: best.title,
          confidence: best.score,
          message: 'Matched on ITAD but no current storefront price is available.',
        };
      }

      const quotes: PriceQuote[] = deals.slice(0, 8).map((deal) => {
        const current = Number(deal.price?.amount ?? 0);
        const original = Number(deal.regular?.amount ?? current);
        return {
          provider: 'itad',
          store: deal.shop?.name || 'Unknown store',
          region,
          currency: deal.price?.currency || 'USD',
          currentPrice: current,
          originalPrice: original,
          discountPercentage: Math.max(0, Math.min(100, Math.round(Number(deal.cut ?? 0)))),
          priceUrl: deal.url ?? null,
          status: current === 0 && original === 0 ? 'free_to_play' : 'available',
          confidence: Number(best.score.toFixed(3)),
          matchMethod: best.method,
          providerGameRef: best.id,
        };
      });

      return {
        provider: this.name,
        status: 'ok',
        quotes,
        candidateTitle: best.title,
        confidence: best.score,
      };
    } catch (err) {
      return {
        provider: this.name,
        status: 'error',
        quotes: [],
        message: describeHttpError(err),
      };
    }
  }
}
