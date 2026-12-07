import { env } from '../../../config/env.js';
import { PRICE_CACHE_TTL_MS, PRICE_MIN_CONFIDENCE } from '../../../config/constants.js';
import { GameRepository } from '../../../repositories/game.repository.js';
import { LibraryRepository } from '../../../repositories/library.repository.js';
import { PriceQueueRepository } from '../../../repositories/price-queue.repository.js';
import { PriceRepository } from '../../../repositories/price.repository.js';
import { ProviderHealthRepository } from '../../../repositories/provider-health.repository.js';
import { AppError } from '../../../utils/app-error.js';
import { CheapSharkProvider } from './providers/cheapshark.provider.js';
import { EgdataProvider } from './providers/egdata.provider.js';
import { ItadProvider } from './providers/itad.provider.js';
import {
  PriceRefreshResult,
  PricingGame,
  PricingProvider,
  ProviderLookupResult,
} from './types.js';

export interface PricingDiagnostics {
  generatedAt: string;
  region: string;
  minConfidence: number;
  providers: Array<{ name: string; configured: boolean }>;
  health: Array<{
    provider: string;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    lastError: string | null;
    consecutiveFailures: number;
    totalSuccesses: number;
    totalFailures: number;
  }>;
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

export class PricingEngineService {
  constructor(
    private readonly providers: PricingProvider[] = [
      new EgdataProvider(),
      new ItadProvider(),
      new CheapSharkProvider(),
    ],
    private readonly gameRepo = new GameRepository(),
    private readonly libraryRepo = new LibraryRepository(),
    private readonly priceRepo = new PriceRepository(),
    private readonly queueRepo = new PriceQueueRepository(),
    private readonly healthRepo = new ProviderHealthRepository()
  ) {}

  getProviders(): Array<{ name: string; configured: boolean }> {
    return this.providers.map((provider) => ({
      name: provider.name,
      configured: provider.isConfigured(),
    }));
  }

  async enqueueGames(gameIds: string[], options: { requeueCompleted?: boolean } = {}): Promise<number> {
    return this.queueRepo.enqueueMany([...new Set(gameIds)], options);
  }

  async enqueueUserLibrary(
    userId: string,
    options: { requeueCompleted?: boolean } = {}
  ): Promise<number> {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    return this.enqueueGames(
      rows.map((row) => row.game_id),
      options
    );
  }

  /**
   * Looks up one game through the providers in priority order (EGDATA, ITAD,
   * CheapShark). The first confident match wins; uncertain matches are
   * reported for review and never stored as accepted prices.
   */
  async refreshGame(
    gameId: string,
    options: { force?: boolean; region?: string } = {}
  ): Promise<PriceRefreshResult> {
    const game = await this.gameRepo.findById(gameId);
    if (!game) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');

    const region = (options.region || env.PRICING_REGION).toUpperCase();

    if (!options.force) {
      const cached = await this.priceRepo.findPricesForGame(gameId);
      const isFresh = cached.some(
        (row) =>
          row.region === region &&
          Date.now() - new Date(row.updated_at).getTime() < PRICE_CACHE_TTL_MS
      );
      if (isFresh) {
        return {
          status: 'cached',
          provider: null,
          confidence: null,
          quotes: cached.length,
          message: null,
          attempts: [],
        };
      }
    }

    const mappings = await this.gameRepo.getPlatformIdsForGame(gameId);
    const pricingGame: PricingGame = {
      id: game.id,
      title: game.title,
      normalizedTitle: game.normalized_title,
      editionTag: game.edition_tag,
      externalIds: mappings.map((mapping) => ({
        platformSlug: mapping.platform_slug,
        externalGameId: mapping.external_game_id,
      })),
    };

    const attempts: ProviderLookupResult[] = [];
    for (const provider of this.providers) {
      if (!provider.isConfigured()) {
        attempts.push({ provider: provider.name, status: 'not_configured', quotes: [] });
        continue;
      }

      const result = await provider.lookup(pricingGame, region);
      attempts.push(result);

      if (result.status === 'ok') {
        await this.healthRepo.record(provider.name, 'success');
      } else if (result.status === 'error') {
        await this.healthRepo.record(provider.name, 'failure', result.message ?? 'Provider error');
        continue;
      }

      if (result.status === 'ok' && result.quotes.length > 0) {
        for (const quote of result.quotes) {
          await this.priceRepo.upsertGamePrice({
            gameId,
            store: quote.store,
            region: quote.region,
            currency: quote.currency,
            currentPrice: quote.currentPrice,
            originalPrice: quote.originalPrice,
            discountPercentage: quote.discountPercentage,
            priceUrl: quote.priceUrl,
            source: quote.provider,
            matchConfidence: quote.confidence,
            matchMethod: quote.matchMethod,
            status: quote.status,
            providerGameRef: quote.providerGameRef,
          });
        }
        return {
          status: 'priced',
          provider: provider.name,
          confidence: result.confidence ?? result.quotes[0].confidence,
          quotes: result.quotes.length,
          message: result.message ?? null,
          attempts,
        };
      }

      if (result.status === 'needs_review') {
        return {
          status: 'needs_review',
          provider: provider.name,
          confidence: result.confidence ?? null,
          quotes: 0,
          message: result.message ?? 'Low-confidence match requires review.',
          attempts,
        };
      }
      // no_match → fall through to the next provider
    }

    const errors = attempts
      .filter((attempt) => attempt.status === 'error')
      .map((attempt) => `${attempt.provider}: ${attempt.message}`);
    return {
      status: 'unmatched',
      provider: null,
      confidence: null,
      quotes: 0,
      message: errors.length > 0 ? errors.join('; ') : 'No provider matched this game.',
      attempts,
    };
  }

  async processQueueBatch(
    limit = 3
  ): Promise<{ processed: number; priced: number; needsReview: number; failed: number }> {
    const jobs = await this.queueRepo.claimBatch(limit);
    const summary = { processed: 0, priced: 0, needsReview: 0, failed: 0 };

    for (const job of jobs) {
      try {
        const result = await this.refreshGame(job.game_id, { force: true });
        if (result.status === 'priced' || result.status === 'cached') {
          await this.queueRepo.markDone(job.game_id);
          summary.priced++;
        } else if (result.status === 'needs_review') {
          await this.queueRepo.markNeedsReview(job.game_id, result.message ?? 'Needs review.');
          summary.needsReview++;
        } else {
          await this.queueRepo.markFailed(job.game_id, result.message ?? 'No provider matched.', job.attempts);
          summary.failed++;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await this.queueRepo.markFailed(job.game_id, message, job.attempts);
        summary.failed++;
      }
      summary.processed++;
    }

    return summary;
  }

  async getDiagnostics(userId: string): Promise<PricingDiagnostics> {
    const [totalGames, pricedGames, statusCounts, queueStats, problems, recentPrices, health] =
      await Promise.all([
        this.libraryRepo.countDistinctGamesForUser(userId),
        this.priceRepo.countPricedGamesForUser(userId, PRICE_MIN_CONFIDENCE),
        this.priceRepo.getStatusCountsForUser(userId),
        this.queueRepo.getStatsForUser(userId),
        this.queueRepo.getProblemsForUser(userId),
        this.priceRepo.getRecentPricesForUser(userId),
        this.healthRepo.listAll(),
      ]);

    const queue = queueStats.byStatus;
    return {
      generatedAt: new Date().toISOString(),
      region: env.PRICING_REGION,
      minConfidence: PRICE_MIN_CONFIDENCE,
      providers: this.getProviders(),
      health: health.map((row) => ({
        provider: row.provider,
        lastSuccessAt: row.last_success_at,
        lastFailureAt: row.last_failure_at,
        lastError: row.last_error,
        consecutiveFailures: Number(row.consecutive_failures),
        totalSuccesses: Number(row.total_successes),
        totalFailures: Number(row.total_failures),
      })),
      coverage: {
        totalGames,
        pricedGames,
        coveragePercentage:
          totalGames > 0 ? Number(((pricedGames / totalGames) * 100).toFixed(1)) : 0,
        pendingGames: queue.pending ?? 0,
        processingGames: queue.processing ?? 0,
        needsReviewGames: queue.needs_review ?? 0,
        failedGames: queue.failed ?? 0,
        neverQueuedGames: Math.max(0, totalGames - queueStats.queuedGames),
      },
      queue,
      priceRowsByStatus: statusCounts.map((row) => ({
        status: row.status,
        count: Number(row.count),
      })),
      unmatchedGames: problems.map((row) => ({
        gameId: row.game_id,
        title: row.title,
        coverImage: row.cover_image,
        status: row.status,
        attempts: Number(row.attempts),
        lastError: row.last_error,
        updatedAt: row.updated_at,
      })),
      recentPrices: recentPrices.map((row) => ({
        gameId: row.game_id,
        title: row.title,
        store: row.store,
        provider: row.source,
        region: row.region,
        currency: row.currency,
        currentPrice: Number(row.current_price),
        originalPrice: Number(row.original_price),
        discountPercentage: Number(row.discount_percentage),
        status: row.status,
        confidence: Number(row.match_confidence),
        matchMethod: row.match_method,
        updatedAt: row.updated_at,
      })),
    };
  }
}
