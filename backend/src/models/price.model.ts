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
  source: 'cheapshark' | 'steam_store' | 'manual';
  updated_at: string;
}

export interface CurrencyRateRow {
  base_currency: string;
  target_currency: string;
  rate: number;
  updated_at: string;
}
