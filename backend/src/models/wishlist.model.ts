export interface WishlistRow {
  id: string;
  user_id: string;
  game_id: string;
  target_price: number | null;
  currency: string;
  created_at: string;
  updated_at: string;
}
