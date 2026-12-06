export interface WishlistItem {
  id: string;
  gameId: string;
  title: string;
  coverImage: string | null;
  genres: string[];
  releaseDate: string | null;
  targetPrice: number | null;
  currency: string;
  createdAt: string;
  currentBestPrice: {
    store: string;
    currentPrice: number;
    originalPrice: number;
    discountPercentage: number;
    priceUrl: string | null;
    updatedAt: string;
  } | null;
  meetsTargetPrice: boolean;
  priceStatus: 'price_unavailable' | 'target_met' | 'on_sale' | 'tracking';
}

export interface WishlistResponse {
  items: WishlistItem[];
  summary: {
    totalCount: number;
    dealsMatchedCount: number;
    totalEstimatedCurrentValue: number;
    currency: string;
    isEstimate: boolean;
  };
}
