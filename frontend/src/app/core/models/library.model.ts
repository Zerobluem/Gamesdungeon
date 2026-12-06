export interface LibraryCopy {
  userGameId: string;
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
  storeUrl: string | null;
}

export interface UnifiedLibraryItem {
  gameId: string;
  title: string;
  editionTag: string | null;
  coverImage: string | null;
  backgroundImage: string | null;
  releaseDate: string | null;
  developer: string | null;
  publisher: string | null;
  genres: string[];
  metacriticScore: number | null;
  totalPlaytimeMinutes: number | null;
  recentPlaytimeMinutes: number;
  isDuplicate: boolean;
  estimatedCurrentPriceUsd: number | null;
  estimatedRetailPriceUsd: number | null;
  copies: LibraryCopy[];
}

export interface LibraryResponse {
  items: UnifiedLibraryItem[];
  total: number;
  page: number;
  pageSize: number;
  availableGenres: string[];
}

export interface EpicPreviewItem {
  rowIndex: number;
  externalId: string;
  title: string;
  playtimeMinutes: number | null;
  ownershipType: string;
  acquiredAt: string | null;
  matchStatus: 'matched_exact' | 'matched_fuzzy' | 'new_game';
  matchedGameId: string | null;
  matchedTitle: string | null;
  alreadyOwnedOnEpic: boolean;
  similarityScore: number;
}

export interface DuplicatesResponse {
  totalDuplicatedGames: number;
  potentialRedundantCopies: number;
  estimatedDuplicateValueUsd: number;
  exactDuplicates: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    editionTag: string | null;
    platforms: Array<{
      platformId: number;
      platformName: string;
      platformSlug: 'steam' | 'epic';
      ownershipType: string;
      playtimeMinutes: number | null;
    }>;
    totalPlaytimeMinutes: number;
  }>;
  fuzzySuggestions: Array<{
    sourceGameId: string;
    sourceTitle: string;
    sourceEditionTag: string | null;
    sourcePlatforms: string[];
    targetGameId: string;
    targetTitle: string;
    targetEditionTag: string | null;
    targetPlatforms: string[];
    similarityScore: number;
    editionMismatchWarning: boolean;
  }>;
}
