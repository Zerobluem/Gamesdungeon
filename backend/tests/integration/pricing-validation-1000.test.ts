import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, getDb, initDatabase } from '../../src/config/database.js';
import { GameRepository } from '../../src/repositories/game.repository.js';
import { LibraryRepository } from '../../src/repositories/library.repository.js';
import { PriceRepository } from '../../src/repositories/price.repository.js';
import { AuthService } from '../../src/services/auth/auth.service.js';
import { PricingEngineService } from '../../src/services/pricing/engine/pricing-engine.service.js';
import {
  PriceProviderName,
  PricingProvider,
  ProviderLookupResult,
} from '../../src/services/pricing/engine/types.js';
import { normalizeTitle } from '../../src/utils/title-normalizer.js';

type Outcome =
  | 'egdata_ok'
  | 'itad_ok'
  | 'cheapshark_ok'
  | 'ambiguous'
  | 'ambiguous_edition'
  | 'no_match'
  | 'f2p'
  | 'delisted';

const TOTAL_GAMES = 1000;

function buildDataset(): Map<string, Outcome> {
  const outcomes = new Map<string, Outcome>();
  for (let i = 0; i < TOTAL_GAMES; i++) {
    let title: string;
    let outcome: Outcome;

    if (i < 700) {
      title = `Legend of Test ${i}`;
      if (i % 10 === 0) outcome = 'ambiguous';
      else if (i % 13 === 0) outcome = 'no_match';
      else if (i % 11 === 0) outcome = 'itad_ok';
      else if (i % 29 === 0) outcome = 'cheapshark_ok';
      else outcome = 'egdata_ok';
    } else if (i < 800) {
      title = `Legend of Test ${i - 700} Deluxe Edition`;
      outcome = 'ambiguous_edition';
    } else if (i < 860) {
      title = `Remaster Saga ${i} Remastered`;
      outcome = 'ambiguous_edition';
    } else if (i < 900) {
      title = `Expansion Saga ${i} - Expansion Pack`;
      outcome = 'egdata_ok';
    } else if (i < 940) {
      title = `Bundle Saga ${i} Bundle`;
      outcome = 'egdata_ok';
    } else if (i < 960) {
      title = `Free Arena ${i}`;
      outcome = 'f2p';
    } else {
      title = `Delisted Saga ${i}`;
      outcome = 'delisted';
    }

    outcomes.set(title, outcome);
  }
  return outcomes;
}

function makeProvider(
  name: PriceProviderName,
  outcomes: Map<string, Outcome>,
  handles: (outcome: Outcome) => boolean
): PricingProvider {
  return {
    name,
    isConfigured: () => true,
    async lookup(game, region): Promise<ProviderLookupResult> {
      const outcome = outcomes.get(game.title);
      if (!outcome) return { provider: name, status: 'no_match', quotes: [] };

      if (name === 'egdata' && outcome === 'ambiguous') {
        return {
          provider: name,
          status: 'needs_review',
          quotes: [],
          candidateTitle: `${game.title} Deluxe Edition`,
          confidence: 0.72,
          message: 'edition mismatch',
        };
      }
      if (name === 'egdata' && outcome === 'ambiguous_edition') {
        const base = game.title.replace(/ Deluxe Edition$/, '').replace(/ Remastered$/, '');
        return {
          provider: name,
          status: 'needs_review',
          quotes: [],
          candidateTitle: base,
          confidence: 0.72,
          message: 'edition mismatch',
        };
      }

      if (!handles(outcome)) return { provider: name, status: 'no_match', quotes: [] };

      const status =
        outcome === 'f2p' ? 'free_to_play' : outcome === 'delisted' ? 'unavailable' : 'available';
      const price = status === 'available' ? 9.99 + (game.title.length % 50) : 0;

      return {
        provider: name,
        status: 'ok',
        confidence: 0.99,
        quotes: [
          {
            provider: name,
            store:
              name === 'egdata' ? 'Epic Games Store' : name === 'itad' ? 'Steam' : 'GOG',
            region,
            currency: 'USD',
            currentPrice: price,
            originalPrice: price * 2,
            discountPercentage: price > 0 ? 50 : 0,
            priceUrl: null,
            status,
            confidence: 0.99,
            matchMethod: 'normalized_title',
            providerGameRef: `gt:${game.title}`,
          },
        ],
      };
    },
  };
}

describe('Pricing engine validation with 1,000 games', () => {
  const outcomes = buildDataset();
  let userId = '';

  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });

    const auth = new AuthService();
    const registered = await auth.register({
      username: 'scale_user',
      email: 'scale@example.com',
      password: 'Password123!',
    });
    userId = registered.user.id;

    const gameRepo = new GameRepository();
    const libraryRepo = new LibraryRepository();
    const db = getDb();

    await db.withTransaction(async (tx) => {
      for (const title of outcomes.keys()) {
        const norm = normalizeTitle(title);
        await gameRepo.create(
          { title, normalizedTitle: norm.baseNormalized, editionTag: norm.editionTag },
          tx
        );
      }
    });

    const allGames = await gameRepo.listEntireCatalog();
    await db.withTransaction(async (tx) => {
      for (const game of allGames) {
        await libraryRepo.upsertOwnership(
          {
            userId,
            gameId: game.id,
            platformId: 2,
            ownershipType: 'purchased',
            playtimeMinutes: 0,
          },
          tx
        );
      }
    });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('processes the full dataset with measurable, non-fabricated coverage', async () => {
    const egdata = makeProvider('egdata', outcomes, (o) =>
      ['egdata_ok', 'f2p', 'delisted'].includes(o)
    );
    const itad = makeProvider('itad', outcomes, (o) => o === 'itad_ok');
    const cheapshark = makeProvider('cheapshark', outcomes, (o) => o === 'cheapshark_ok');
    const engine = new PricingEngineService([egdata, itad, cheapshark]);

    const gameRepo = new GameRepository();
    const allGames = await gameRepo.listEntireCatalog();
    expect(allGames).toHaveLength(TOTAL_GAMES);

    await engine.enqueueGames(allGames.map((game) => game.id));

    let processed = 0;
    for (let batch = 0; batch < 5; batch++) {
      const summary = await engine.processQueueBatch(200);
      processed += summary.processed;
    }

    const db = getDb();
    const priceRows = await db.query<{
      game_id: string;
      title: string;
      status: string;
      source: string;
      provider_game_ref: string | null;
      match_confidence: number;
    }>(
      `SELECT gp.game_id, g.title, gp.status, gp.source, gp.provider_game_ref, gp.match_confidence
       FROM game_prices gp
       INNER JOIN games g ON g.id = gp.game_id`
    );

    const titleByGameId = new Map(allGames.map((game) => [game.id, game.title]));
    const queueRows = await db.query<{ status: string; count: number }>(
      'SELECT status, count(*) AS count FROM price_enrichment_queue GROUP BY status'
    );
    const queueByStatus: Record<string, number> = {};
    for (const row of queueRows) queueByStatus[row.status] = Number(row.count);

    const outcomeList = [...outcomes.values()];
    const expectedAmbiguous = outcomeList.filter(
      (o) => o === 'ambiguous' || o === 'ambiguous_edition'
    ).length;
    const expectedNoMatch = outcomeList.filter((o) => o === 'no_match').length;
    const expectedAccepted = TOTAL_GAMES - expectedAmbiguous - expectedNoMatch;

    const byProvider: Record<string, number> = {};
    for (const row of priceRows) byProvider[row.source] = (byProvider[row.source] ?? 0) + 1;

    const pricedTitles = new Set(priceRows.map((row) => row.title));
    const ambiguousRejected = [...outcomes.entries()].filter(
      ([title, outcome]) =>
        (outcome === 'ambiguous' || outcome === 'ambiguous_edition') && !pricedTitles.has(title)
    ).length;

    const metrics = {
      totalGames: TOTAL_GAMES,
      processed,
      acceptedIndividualPrices: priceRows.length,
      verifiedIndividualPrices: priceRows.filter(
        (row) => row.status === 'available' && Number(row.match_confidence) >= 0.8
      ).length,
      freeToPlay: priceRows.filter((row) => row.status === 'free_to_play').length,
      unavailable: priceRows.filter((row) => row.status === 'unavailable').length,
      historicalPricesOnly: 0,
      ambiguousRejected,
      unmatchedGames: queueByStatus.failed ?? 0,
      pendingJobs: (queueByStatus.pending ?? 0) + (queueByStatus.processing ?? 0),
      failedJobs: queueByStatus.failed ?? 0,
      needsReviewJobs: queueByStatus.needs_review ?? 0,
      incorrectMatches: priceRows.filter(
        (row) => row.provider_game_ref !== `gt:${titleByGameId.get(row.game_id)}`
      ).length,
      lowConfidenceStored: priceRows.filter((row) => Number(row.match_confidence) < 0.8).length,
      byProvider,
    };

    console.log('[pricing-validation]', JSON.stringify(metrics, null, 2));

    expect(metrics.processed).toBe(TOTAL_GAMES);
    expect(metrics.acceptedIndividualPrices).toBe(expectedAccepted);
    expect(metrics.ambiguousRejected).toBe(expectedAmbiguous);
    expect(metrics.unmatchedGames).toBe(expectedNoMatch);
    expect(metrics.pendingJobs).toBe(0);
    expect(metrics.incorrectMatches).toBe(0);
    expect(metrics.lowConfidenceStored).toBe(0);
    expect(metrics.byProvider.egdata).toBeGreaterThan(0);
    expect(metrics.byProvider.itad).toBeGreaterThan(0);
    expect(metrics.byProvider.cheapshark).toBeGreaterThan(0);
    expect(metrics.freeToPlay).toBe(
      outcomeList.filter((outcome) => outcome === 'f2p').length
    );
    expect(metrics.unavailable).toBe(
      outcomeList.filter((outcome) => outcome === 'delisted').length
    );
  });

  it('does not erase valid prices when every provider later fails', async () => {
    const existing = await getDb().queryOne<{ game_id: string }>(
      'SELECT game_id FROM game_prices LIMIT 1'
    );
    expect(existing?.game_id).toBeTruthy();

    const failing: PricingProvider = {
      name: 'egdata',
      isConfigured: () => true,
      lookup: async () => ({
        provider: 'egdata',
        status: 'error',
        quotes: [],
        message: 'provider outage',
      }),
    };
    const engine = new PricingEngineService([failing]);

    const result = await engine.refreshGame(existing!.game_id, { force: true });
    expect(result.status).toBe('unmatched');

    const remaining = await new PriceRepository().findPricesForGame(existing!.game_id);
    expect(remaining.length).toBeGreaterThanOrEqual(1);
  });
});
