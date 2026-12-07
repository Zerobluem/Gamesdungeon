import { env } from '../../../../config/env.js';
import { CheapSharkClient } from '../../cheapshark.client.js';
import { describeHttpError } from '../http.js';
import { scoreTitleMatch } from '../match-confidence.js';
import { PriceQuote, PricingGame, PricingProvider, ProviderLookupResult } from '../types.js';

export class CheapSharkProvider implements PricingProvider {
  readonly name = 'cheapshark' as const;

  constructor(
    private readonly client: CheapSharkClient = new CheapSharkClient(),
    private readonly minConfidence: number = env.PRICING_MIN_CONFIDENCE
  ) {}

  isConfigured(): boolean {
    return true;
  }

  async lookup(game: PricingGame, region: string): Promise<ProviderLookupResult> {
    try {
      const deals = await this.client.findDealsByTitle(game.title);
      if (deals.length === 0) {
        return { provider: this.name, status: 'no_match', quotes: [], message: 'No CheapShark deals found.' };
      }

      const scored = deals
        .map((deal) => ({
          deal,
          ...scoreTitleMatch(game.title, game.editionTag, deal.title),
        }))
        .sort((a, b) => b.score - a.score);

      const accepted = scored.filter((entry) => entry.score >= this.minConfidence);
      if (accepted.length === 0) {
        return {
          provider: this.name,
          status: 'needs_review',
          quotes: [],
          candidateTitle: scored[0].deal.title,
          confidence: scored[0].score,
          message: `Low-confidence CheapShark match: ${scored[0].reason}`,
        };
      }

      // One quote per store, cheapest among the confident matches.
      const byStore = new Map<string, (typeof accepted)[number]>();
      for (const entry of accepted) {
        const existing = byStore.get(entry.deal.store);
        if (!existing || entry.deal.currentPrice < existing.deal.currentPrice) {
          byStore.set(entry.deal.store, entry);
        }
      }

      const quotes: PriceQuote[] = [...byStore.values()].map(({ deal, score, method }) => ({
        provider: 'cheapshark',
        store: deal.store,
        region,
        currency: 'USD',
        currentPrice: deal.currentPrice,
        originalPrice: deal.originalPrice,
        discountPercentage: deal.discountPercentage,
        priceUrl: deal.priceUrl,
        status:
          deal.currentPrice === 0 && deal.originalPrice === 0 ? 'free_to_play' : 'available',
        confidence: Number(score.toFixed(3)),
        matchMethod: method,
        providerGameRef: null,
      }));

      return {
        provider: this.name,
        status: 'ok',
        quotes,
        candidateTitle: scored[0].deal.title,
        confidence: scored[0].score,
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
