export interface GameRow {
  id: string;
  title: string;
  normalized_title: string;
  edition_tag: string | null;
  description: string | null;
  cover_image: string | null;
  background_image: string | null;
  release_date: string | null;
  developer: string | null;
  publisher: string | null;
  genres: string | null; // JSON array string
  rawg_id: number | null;
  metacritic_score: number | null;
  metadata_source: 'rawg' | 'steam' | 'manual' | 'none';
  is_manually_edited: number | boolean;
  metadata_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GamePlatformIdRow {
  id: string;
  game_id: string;
  platform_id: number;
  external_game_id: string;
  store_url: string | null;
}

export interface UserGameRow {
  id: string;
  user_id: string;
  game_id: string;
  platform_id: number;
  ownership_type: string;
  playtime_minutes: number | null;
  recent_playtime_minutes: number | null;
  installation_status: string;
  purchase_price: number | null;
  purchase_currency: string | null;
  acquired_at: string | null;
  imported_at: string;
  updated_at: string;
}
