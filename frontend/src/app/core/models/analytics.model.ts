export interface OverviewAnalytics {
  totalUniqueGames: number;
  totalOwnershipEntries: number;
  steamGamesCount: number;
  epicGamesCount: number;
  duplicateGamesCount: number;
  totalPlaytimeMinutes: number;
  totalPlaytimeHours: number;
  unplayedGamesCount: number;
  estimatedCollectionValue: number;
  estimatedRetailValue: number;
  currency: string;
  isValuationEstimate: boolean;
  recentlyPlayed: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    platform: string;
    recentPlaytimeMinutes: number;
    totalPlaytimeMinutes: number;
  }>;
  mostPlayed: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    platforms: string[];
    playtimeMinutes: number;
  }>;
  recentSyncs: Array<{
    id: string;
    platform_name: string;
    platform_slug: string;
    status: string;
    games_imported: number;
    games_updated: number;
    error_message: string | null;
    started_at: string;
  }>;
}

export interface PlaytimeAnalytics {
  totalMinutes: number;
  totalHours: number;
  averageMinutesPerGame: number;
  averageMinutesPerPlayedGame: number;
  mostPlayedGame: { gameId: string; title: string; playtimeMinutes: number } | null;
  topFiveGames: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    platforms: string[];
    playtimeMinutes: number;
  }>;
  recentlyPlayedGames: Array<{
    gameId: string;
    title: string;
    recentPlaytimeMinutes: number;
  }>;
  zeroPlaytimeCount: number;
  platformDistribution: Array<{ platform: string; slug: string; minutes: number }>;
}

export interface GenreAnalytics {
  totalGenres: number;
  genres: Array<{
    genre: string;
    gameCount: number;
    playtimeMinutes: number;
    playtimeHours: number;
    percentageOfCollection: number;
  }>;
}

export interface PlatformAnalytics {
  totalOwnershipEntries: number;
  platforms: Array<{
    platformId: number;
    name: string;
    slug: string;
    gameCount: number;
    percentage: number;
    playtimeMinutes: number;
    playtimeHours: number;
    estimatedValueUsd: number;
    duplicateCount: number;
  }>;
}

export interface BacklogAnalytics {
  totalUniqueGames: number;
  neverPlayedCount: number;
  underOneHourCount: number;
  underFiveHoursCount: number;
  playedFivePlusHoursCount: number;
  unknownPlaytimeCount: number;
  notPlayedRecentlyCount: number;
  oldestUnplayedGames: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    releaseDate: string | null;
    importedAt: string;
    platforms: string[];
  }>;
}

export interface ValuationAnalytics {
  isEstimate: boolean;
  disclaimer: string;
  conversion: {
    targetCurrency: string;
    effectiveCurrency: string;
    rate: number;
    isEstimate: boolean;
    conversionSource: string;
    unavailableReason?: string;
  };
  pricedGamesCount: number;
  unpricedGamesCount: number;
  totalUniqueGames: number;
  estimatedCurrentMarketValue: number;
  estimatedRetailValue: number;
  estimatedSavings: number;
  unplayedCollectionValue: number;
  duplicateCollectionValue: number;
  recordedActualSpending: number | null;
  recordedPurchasesCount: number;
  averageGamePrice: number;
  averageDiscountPercentage: number;
}
