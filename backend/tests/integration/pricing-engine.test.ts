import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, initDatabase } from '../../src/config/database.js';
import { LibraryRepository } from '../../src/repositories/library.repository.js';
import { PriceRepository } from '../../src/repositories/price.repository.js';
import { ProviderHealthRepository } from '../../src/repositories/provider-health.repository.js';
import { AuthService } from '../../src/services/auth/auth.service.js';
import { GameCatalogService } from '../../src/services/games/game-catalog.service.js';
import { PricingEngineService } from '../../src/services/pricing/engine/pricing-engine.service.js';
import {
  PriceProviderName,
  PricingProvider,
  ProviderLookupResult,
} from '../../src/services/pricing/engine/types.js';

class FakeProvider implements PricingProvider {
  calls = 0;

  constructor(
    readonly name: PriceProviderName,
    private readonly behavior: (title: string) => ProviderLookupResult
  ) {}

  isConfigured(): boolean {
    return true;
  }

  async lookup(game: { title: string }): Promise<ProviderLookupResult> {
    this.calls++;
    return this.behavior(game.title);
  }
}

function okResult(provider: PriceProviderName, price = 10): ProviderLookupResult {
  return {
    provider,
    status: 'ok',
    confidence: 0.99,
    quotes: [
      {
        provider,
        store: 'Epic Games Store',
        region: 'US',
        currency: 'USD',
        currentPrice: price,
        originalPrice: price * 2,
        discountPercentage: 50,
        priceUrl: null,
        status: 'available',
        confidence: 0.99,
        matchMethod: 'normalized_title',
        providerGameRef: 'ref-1',
      },
    ],
  };
}

describe('Pricing engine', () => {
  const auth = new AuthService();
  const catalog = new GameCatalogService();
  const libraryRepo = new LibraryRepository();
  const priceRepo = new PriceRepository();
  let userId = '';

  async function createOwnedGame(title: string, externalId: string): Promise<string> {
    const game = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId,
        title,
        platform: 'epic',
        playtimeMinutes: 0,
        ownershipType: 'purchased',
      },
      2
    );
    await libraryRepo.upsertOwnership({
      userId,
      gameId: game.id,
      platformId: 2,
      ownershipType: 'purchased',
      playtimeMinutes: 0,
    });
    return game.id;
  }

  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
    const registered = await auth.register({
      username: 'pricing_user',
      email: 'pricing@example.com',
      password: 'Password123!',
    });
    userId = registered.user.id;
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('stores provider provenance, confidence and status, then serves the cache', async () => {
    const gameId = await createOwnedGame('Priced Game', 'priced-1');
    const provider = new FakeProvider('egdata', () => okResult('egdata', 12.5));
    const engine = new PricingEngineService([provider]);

    const first = await engine.refreshGame(gameId, { force: true });
    expect(first.status).toBe('priced');
    expect(first.provider).toBe('egdata');

    const prices = await priceRepo.findPricesForGame(gameId);
    expect(prices).toHaveLength(1);
    expect(prices[0].source).toBe('egdata');
    expect(Number(prices[0].match_confidence)).toBeCloseTo(0.99);
    expect(prices[0].status).toBe('available');
    expect(prices[0].provider_game_ref).toBe('ref-1');

    const second = await engine.refreshGame(gameId);
    expect(second.status).toBe('cached');
    expect(provider.calls).toBe(1);
  });

  it('never stores an uncertain match as an accepted price', async () => {
    const gameId = await createOwnedGame('Review Game', 'review-1');
    const provider = new FakeProvider('egdata', () => ({
      provider: 'egdata',
      status: 'needs_review',
      quotes: [],
      candidateTitle: 'Review Game Deluxe Edition',
      confidence: 0.7,
      message: 'Low-confidence match.',
    }));
    const engine = new PricingEngineService([provider]);

    const result = await engine.refreshGame(gameId, { force: true });
    expect(result.status).toBe('needs_review');
    expect(await priceRepo.findPricesForGame(gameId)).toHaveLength(0);
  });

  it('falls back to the next provider and records provider health', async () => {
    const gameId = await createOwnedGame('Fallback Game', 'fallback-1');
    const failing = new FakeProvider('egdata', () => ({
      provider: 'egdata',
      status: 'error',
      quotes: [],
      message: 'upstream exploded',
    }));
    const succeeding = new FakeProvider('itad', () => okResult('itad', 20));
    const engine = new PricingEngineService([failing, succeeding]);

    const result = await engine.refreshGame(gameId, { force: true });
    expect(result.status).toBe('priced');
    expect(result.provider).toBe('itad');

    const health = await new ProviderHealthRepository().listAll();
    const egdataHealth = health.find((row) => row.provider === 'egdata');
    expect(Number(egdataHealth?.consecutive_failures)).toBe(1);
    expect(egdataHealth?.last_error).toContain('upstream exploded');
    const itadHealth = health.find((row) => row.provider === 'itad');
    expect(Number(itadHealth?.total_successes)).toBeGreaterThanOrEqual(1);
  });

  it('backs off failed lookups and only requeues explicitly', async () => {
    const gameId = await createOwnedGame('Failing Game', 'failing-1');
    const failing = new FakeProvider('egdata', () => ({
      provider: 'egdata',
      status: 'error',
      quotes: [],
      message: 'boom',
    }));
    const engine = new PricingEngineService([failing]);

    await engine.enqueueGames([gameId]);
    const first = await engine.processQueueBatch(10);
    expect(first.failed).toBe(1);

    // Backoff prevents an immediate retry, and automatic enqueue leaves it alone.
    expect(await engine.enqueueGames([gameId])).toBe(0);
    const second = await engine.processQueueBatch(10);
    expect(second.processed).toBe(0);

    // Explicit requeue (the "Queue All Games" action) resets it.
    expect(await engine.enqueueGames([gameId], { requeueCompleted: true })).toBe(1);
  });

  it('processes queued games in the background and exposes diagnostics', async () => {
    const gameId = await createOwnedGame('Queued Game', 'queued-1');
    const provider = new FakeProvider('egdata', () => okResult('egdata', 5));
    const engine = new PricingEngineService([provider]);

    const enqueued = await engine.enqueueGames([gameId]);
    expect(enqueued).toBe(1);
    // A second enqueue for a pending game is a no-op.
    expect(await engine.enqueueGames([gameId])).toBe(0);

    const summary = await engine.processQueueBatch(10);
    expect(summary.processed).toBeGreaterThanOrEqual(1);
    expect(summary.priced).toBeGreaterThanOrEqual(1);

    const diagnostics = await engine.getDiagnostics(userId);
    expect(diagnostics.coverage.totalGames).toBeGreaterThanOrEqual(4);
    expect(diagnostics.coverage.pricedGames).toBeGreaterThanOrEqual(2);
    expect(diagnostics.providers).toEqual([{ name: 'egdata', configured: true }]);
    expect(diagnostics.queue.done).toBeGreaterThanOrEqual(1);
    expect(diagnostics.recentPrices.length).toBeGreaterThanOrEqual(1);
    expect(diagnostics.recentPrices.some((price) => price.provider === 'egdata')).toBe(true);
  });
});
