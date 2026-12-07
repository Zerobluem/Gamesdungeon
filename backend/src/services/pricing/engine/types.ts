import type { PriceStatus } from '../../../models/price.model.js';

export type { PriceStatus };

export type PriceProviderName = 'egdata' | 'itad' | 'cheapshark';

export type MatchMethod = 'external_id' | 'normalized_title' | 'fuzzy_title' | 'manual' | 'legacy';

export interface PricingGame {
  id: string;
  title: string;
  normalizedTitle: string;
  editionTag: string | null;
  externalIds: Array<{ platformSlug: string; externalGameId: string }>;
}

export interface PriceQuote {
  provider: PriceProviderName;
  store: string;
  region: string;
  currency: string;
  currentPrice: number;
  originalPrice: number;
  discountPercentage: number;
  priceUrl: string | null;
  status: PriceStatus;
  confidence: number;
  matchMethod: MatchMethod;
  providerGameRef: string | null;
}

export type ProviderLookupStatus =
  | 'ok'
  | 'no_match'
  | 'needs_review'
  | 'not_configured'
  | 'error';

export interface ProviderLookupResult {
  provider: PriceProviderName;
  status: ProviderLookupStatus;
  quotes: PriceQuote[];
  candidateTitle?: string | null;
  confidence?: number;
  message?: string;
}

export interface PricingProvider {
  readonly name: PriceProviderName;
  isConfigured(): boolean;
  lookup(game: PricingGame, region: string): Promise<ProviderLookupResult>;
}

export interface PriceRefreshResult {
  status: 'priced' | 'cached' | 'needs_review' | 'unmatched';
  provider: PriceProviderName | null;
  confidence: number | null;
  quotes: number;
  message: string | null;
  attempts: ProviderLookupResult[];
}
