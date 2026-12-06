export interface GameDto {
  id: string;
  title: string;
  normalizedTitle: string;
  editionTag: string | null;
  description: string | null;
  coverImage: string | null;
  backgroundImage: string | null;
  releaseDate: string | null;
  developer: string | null;
  publisher: string | null;
  genres: string[];
  rawgId: number | null;
  metacriticScore: number | null;
  metadataSource: string;
  isManuallyEdited: boolean;
}

export interface GameDetailResponse {
  game: GameDto;
  platforms: Array<{
    platformId: number;
    platformName: string;
    platformSlug: 'steam' | 'epic';
    externalGameId: string;
    storeUrl: string | null;
  }>;
  ownership: Array<{
    platformId: number;
    platformName: string;
    platformSlug: 'steam' | 'epic';
    ownershipType: string;
    playtimeMinutes: number | null;
    recentPlaytimeMinutes: number | null;
    installationStatus: string;
    purchasePrice: number | null;
    purchaseCurrency: string | null;
    acquiredAt: string | null;
    importedAt: string;
  }>;
  prices: Array<{
    id: string;
    store: string;
    currency: string;
    current_price: number;
    original_price: number;
    discount_percentage: number;
    price_url: string | null;
    source: string;
    updated_at: string;
  }>;
  achievements: Array<{
    id: string;
    externalId: string;
    name: string;
    description: string | null;
    iconUrl: string | null;
    globalPercentage: number | null;
    unlocked: boolean;
    unlockedAt: string | null;
  }>;
}
