export type PriceSource = 'cheapshark' | 'steam_store' | 'manual' | 'egdata' | 'itad';

export type PriceStatus =
  | 'available'
  | 'free_to_play'
  | 'delisted'
  | 'unavailable'
  | 'unknown'
  | 'pending';

export interface GamePriceRow {
  id: string;
  game_id: string;
  store: string;
  region: string;
  currency: string;
  current_price: number;
  original_price: number;
  discount_percentage: number;
  price_url: string | null;
  source: PriceSource;
  match_confidence: number;
  match_method: string;
  status: PriceStatus;
  provider_game_ref: string | null;
  updated_at: string;
}

export interface CurrencyRateRow {
  base_currency: string;
  target_currency: string;
  rate: number;
  updated_at: string;
}

export interface PriceQueueRow {
  game_id: string;
  status: 'pending' | 'processing' | 'done' | 'failed' | 'needs_review';
  attempts: number;
  last_error: string | null;
  next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderHealthRow {
  provider: string;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  consecutive_failures: number;
  total_successes: number;
  total_failures: number;
}
