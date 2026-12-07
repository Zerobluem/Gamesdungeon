import { env } from '../../../../config/env.js';
import { USER_AGENT } from '../../../../config/constants.js';
import { SlidingWindowRateLimiter } from '../../../../utils/throttle.js';
import { axiosGet, describeHttpError, HttpGet, withProviderRetry } from '../http.js';
import { scoreTitleMatch } from '../match-confidence.js';
import { PriceQuote, PricingGame, PricingProvider, ProviderLookupResult } from '../types.js';

interface EgdataPrice {
  offerId?: string;
  region?: string;
  price?: {
    currencyCode?: string;
    originalPrice?: number;
    discountPrice?: number;
    discount?: number;
  } | null;
  updatedAt?: string;
}

interface EgdataOffer {
  id?: string;
  title?: string | null;
  url?: string | null;
  price?: EgdataPrice | null;
}

interface EgdataSearchResponse {
  offers?: EgdataOffer[];
  total?: number;
}

export class EgdataProvider implements PricingProvider {
  readonly name = 'egdata' as const;

  constructor(
    private readonly httpGet: HttpGet = axiosGet,
    private readonly baseUrl: string = env.EGDATA_API_BASE_URL,
    private readonly minConfidence: number = env.PRICING_MIN_CONFIDENCE,
    // EGDATA documents 1000 requests per hour.
    private readonly limiter: SlidingWindowRateLimiter = new SlidingWindowRateLimiter(
      env.EGDATA_RATE_LIMIT_MAX,
      env.EGDATA_RATE_LIMIT_WINDOW_MS
    )
  ) {}

  isConfigured(): boolean {
    return Boolean(this.baseUrl);
  }

  async lookup(game: PricingGame, region: string): Promise<ProviderLookupResult> {
    try {
      const response = await withProviderRetry(() =>
        this.limiter.schedule(() =>
          this.httpGet(`${this.baseUrl}/search/v2/search`, {
            params: { title: game.title, country: region, limit: 10 },
            timeout: 10000,
            headers: { 'User-Agent': USER_AGENT },
          })
        )
      );

      const offers = (response.data as EgdataSearchResponse)?.offers ?? [];
      if (offers.length === 0) {
        return { provider: this.name, status: 'no_match', quotes: [], message: 'No EGDATA offers found.' };
      }

      let best: { offer: EgdataOffer; score: number; method: 'external_id' | 'normalized_title' | 'fuzzy_title'; reason: string } | null = null;
      for (const offer of offers) {
        if (!offer.title) continue;
        const externalHit = game.externalIds.some(
          (ext) => ext.platformSlug === 'epic' && ext.externalGameId && ext.externalGameId === offer.id
        );
        const match = scoreTitleMatch(game.title, game.editionTag, offer.title);
        const score = externalHit ? 1 : match.score;
        if (!best || score > best.score) {
          best = {
            offer,
            score,
            method: externalHit ? 'external_id' : match.method,
            reason: externalHit ? 'external Epic id matched the EGDATA offer id' : match.reason,
          };
        }
      }

      if (!best) {
        return { provider: this.name, status: 'no_match', quotes: [], message: 'No titled EGDATA offers found.' };
      }

      if (best.score < this.minConfidence) {
        return {
          provider: this.name,
          status: 'needs_review',
          quotes: [],
          candidateTitle: best.offer.title ?? null,
          confidence: best.score,
          message: `Low-confidence EGDATA match: ${best.reason}`,
        };
      }

      const price = best.offer.price?.price;
      if (!price) {
        return {
          provider: this.name,
          status: 'no_match',
          quotes: [],
          candidateTitle: best.offer.title ?? null,
          confidence: best.score,
          message: 'Matched EGDATA offer has no price data.',
        };
      }

      const current = Number(price.discountPrice ?? 0) / 100;
      const original = Number(price.originalPrice ?? price.discountPrice ?? 0) / 100;
      const quote: PriceQuote = {
        provider: 'egdata',
        store: 'Epic Games Store',
        region: best.offer.price?.region || region,
        currency: price.currencyCode || 'USD',
        currentPrice: current,
        originalPrice: original,
        discountPercentage: Math.max(0, Math.min(100, Math.round(Number(price.discount ?? 0)))),
        priceUrl: best.offer.url ?? null,
        status: current === 0 && original === 0 ? 'free_to_play' : 'available',
        confidence: Number(best.score.toFixed(3)),
        matchMethod: best.method,
        providerGameRef: best.offer.id ?? null,
      };

      return {
        provider: this.name,
        status: 'ok',
        quotes: [quote],
        candidateTitle: best.offer.title ?? null,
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
