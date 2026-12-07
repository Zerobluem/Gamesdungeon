export interface PricingProviderInfo {
  name: string;
  configured: boolean;
}

export interface PricingProviderHealth {
  provider: string;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  totalSuccesses: number;
  totalFailures: number;
}

export interface PricingDiagnostics {
  generatedAt: string;
  region: string;
  minConfidence: number;
  providers: PricingProviderInfo[];
  health: PricingProviderHealth[];
  coverage: {
    totalGames: number;
    pricedGames: number;
    coveragePercentage: number;
    pendingGames: number;
    processingGames: number;
    needsReviewGames: number;
    failedGames: number;
    neverQueuedGames: number;
  };
  queue: Record<string, number>;
  priceRowsByStatus: Array<{ status: string; count: number }>;
  unmatchedGames: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    status: string;
    attempts: number;
    lastError: string | null;
    updatedAt: string;
  }>;
  recentPrices: Array<{
    gameId: string;
    title: string;
    store: string;
    provider: string;
    region: string;
    currency: string;
    currentPrice: number;
    originalPrice: number;
    discountPercentage: number;
    status: string;
    confidence: number;
    matchMethod: string;
    updatedAt: string;
  }>;
}
