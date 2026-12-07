import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDatabase, getDb, initDatabase } from '../../src/config/database.js';
import { LibraryRepository } from '../../src/repositories/library.repository.js';
import { PriceRepository } from '../../src/repositories/price.repository.js';
import { GameCatalogService } from '../../src/services/games/game-catalog.service.js';
import { LibraryService } from '../../src/services/library/library.service.js';
import { PricingEngineService } from '../../src/services/pricing/engine/pricing-engine.service.js';
import { PricingProvider } from '../../src/services/pricing/engine/types.js';

// Gated: requires a real MySQL 8 instance (see PROGRESS.md for the command).
const shouldRun = process.env.MYSQL_VERIFY === '1';

interface CookieCarrier {
  headers: Record<string, unknown>;
}

function cookieValue(res: CookieCarrier, name: string): string | null {
  const cookies = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const raw = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!raw) return null;
  return raw.split(';')[0].slice(name.length + 1);
}

describe.skipIf(!shouldRun)('MySQL 8 end-to-end verification', () => {
  const app = createApp();
  const agent = request.agent(app);

  let csrf = '';
  let userId = '';
  let hadesGameId = '';

  beforeAll(async () => {
    await initDatabase();
    expect(getDb().getDriver()).toBe('mysql');
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('applies every migration to an empty database with the expected schema', async () => {
    const db = getDb();

    const tables = await db.query<{ tableName: string }>(
      'SELECT table_name AS tableName FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    const tableNames = tables.map((row) => row.tableName.toLowerCase());
    for (const expected of [
      'users',
      'platforms',
      'linked_accounts',
      'games',
      'game_platform_ids',
      'user_games',
      'game_prices',
      'currency_rates',
      'wishlist',
      'game_achievements',
      'user_achievements',
      'sync_history',
      'duplicate_resolutions',
      'price_enrichment_queue',
      'pricing_provider_health',
      'user_sessions',
      'schema_migrations',
    ]) {
      expect(tableNames, `missing table ${expected}`).toContain(expected);
    }

    const priceColumns = await db.query<{ columnName: string }>(
      "SELECT column_name AS columnName FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'game_prices'"
    );
    const columnNames = priceColumns.map((row) => row.columnName.toLowerCase());
    for (const expected of [
      'match_confidence',
      'match_method',
      'status',
      'provider_game_ref',
      'source',
    ]) {
      expect(columnNames, `missing game_prices.${expected}`).toContain(expected);
    }

    const indexes = await db.query<{ indexName: string }>(
      "SELECT DISTINCT index_name AS indexName FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'user_games'"
    );
    expect(indexes.map((row) => row.indexName.toLowerCase())).toContain('uq_user_game_platform');

    const fks = await db.query<{ constraintName: string }>(
      "SELECT constraint_name AS constraintName FROM information_schema.table_constraints WHERE table_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'"
    );
    const fkNames = fks.map((row) => row.constraintName.toLowerCase());
    for (const expected of [
      'fk_user_games_user',
      'fk_user_games_game',
      'fk_linked_accounts_user',
      'fk_user_sessions_user',
      'fk_price_queue_game',
    ]) {
      expect(fkNames, `missing FK ${expected}`).toContain(expected);
    }

    const seeded = await db.query<{ count: number }>('SELECT COUNT(*) AS count FROM platforms');
    expect(Number(seeded[0].count)).toBe(2);

    const ledger = await db.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename'
    );
    expect(ledger.map((row) => row.filename)).toEqual([
      '001_initial_schema.sql',
      '002_seed_platforms.sql',
      '003_pricing_engine.sql',
      '004_user_sessions.sql',
    ]);
  });

  it('registers through a cookie session and rejects unauthenticated access', async () => {
    const unauth = await request(app).get('/api/library');
    expect(unauth.status).toBe(401);

    const registered = await agent.post('/api/auth/register').send({
      username: 'mysql_user',
      email: 'mysql@example.com',
      password: 'Password123!',
    });
    expect(registered.status).toBe(201);
    csrf = cookieValue(registered, 'gv_csrf')!;
    expect(csrf).toBeTruthy();

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    userId = me.body.data.user.id;
  });

  it('persists library, wishlist, pricing queue and analytics operations', async () => {
    const csrfHeader = { 'X-CSRF-Token': csrf };

    const manual = await agent.post('/api/library/manual').set(csrfHeader).send({
      title: 'Hades',
      platform: 'epic',
      ownershipType: 'purchased',
      playtimeMinutes: 120,
      genres: ['Roguelike', 'Action'],
    });
    expect(manual.status).toBe(201);
    hadesGameId = manual.body.data.gameId;

    const library = await agent.get('/api/library');
    expect(library.body.data.total).toBe(1);
    expect(library.body.data.items[0].title).toBe('Hades');

    // Exercises LIKE on the MySQL JSON genres column.
    const byGenre = await agent.get('/api/library?genre=Roguelike');
    expect(byGenre.status).toBe(200);
    expect(byGenre.body.data.total).toBe(1);

    const bySearch = await agent.get('/api/library?search=had');
    expect(bySearch.body.data.total).toBe(1);

    const paged = await agent.get('/api/library?page=1&pageSize=1');
    expect(paged.body.data.items).toHaveLength(1);
    expect(paged.body.data.total).toBe(1);

    const platforms = await agent.get('/api/platforms');
    expect(platforms.status).toBe(200);
    expect(platforms.body.data.platforms).toHaveLength(2);

    const wishAdded = await agent
      .post('/api/wishlist')
      .set(csrfHeader)
      .send({ title: 'Hollow Knight', targetPrice: 10, currency: 'USD' });
    expect(wishAdded.status).toBe(201);

    const wishlist = await agent.get('/api/wishlist');
    expect(wishlist.body.data.items).toHaveLength(1);
    const wishGameId = wishlist.body.data.items[0].gameId;

    const wishUpdated = await agent
      .put(`/api/wishlist/${wishGameId}`)
      .set(csrfHeader)
      .send({ targetPrice: 5 });
    expect(wishUpdated.status).toBe(200);

    const wishRemoved = await agent.delete(`/api/wishlist/${wishGameId}`).set(csrfHeader);
    expect(wishRemoved.status).toBe(200);

    // Deterministic fake provider: no external calls in this verification.
    const fakeProvider: PricingProvider = {
      name: 'egdata',
      isConfigured: () => true,
      lookup: async () => ({
        provider: 'egdata',
        status: 'ok',
        confidence: 0.99,
        quotes: [
          {
            provider: 'egdata',
            store: 'Epic Games Store',
            region: 'US',
            currency: 'USD',
            currentPrice: 19.99,
            originalPrice: 39.99,
            discountPercentage: 50,
            priceUrl: null,
            status: 'available',
            confidence: 0.99,
            matchMethod: 'normalized_title',
            providerGameRef: 'offer-x',
          },
        ],
      }),
    };
    const engine = new PricingEngineService([fakeProvider]);

    const refreshed = await engine.refreshGame(hadesGameId, { force: true });
    expect(refreshed.status).toBe('priced');

    const prices = await new PriceRepository().findPricesForGame(hadesGameId);
    expect(prices).toHaveLength(1);
    expect(prices[0].source).toBe('egdata');
    expect(Number(prices[0].match_confidence)).toBeCloseTo(0.99);

    await engine.enqueueGames([hadesGameId], { requeueCompleted: true });
    const queueSummary = await engine.processQueueBatch(10);
    expect(queueSummary.processed).toBeGreaterThanOrEqual(1);

    const diagnostics = await engine.getDiagnostics(userId);
    expect(diagnostics.coverage.totalGames).toBe(1);
    expect(diagnostics.coverage.pricedGames).toBe(1);
    expect(diagnostics.recentPrices.some((price) => price.provider === 'egdata')).toBe(true);

    const overview = await agent.get('/api/analytics/overview');
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalUniqueGames).toBe(1);
    expect(overview.body.data.totalPlaytimeMinutes).toBe(120);

    // A never-played game exercises the backlog sort where MySQL returns
    // DATE/TIMESTAMP columns as Date objects.
    const backlogGame = await agent.post('/api/library/manual').set(csrfHeader).send({
      title: 'Backlog Game',
      platform: 'epic',
      ownershipType: 'purchased',
      playtimeMinutes: 0,
    });
    expect(backlogGame.status).toBe(201);

    for (const endpoint of ['overview', 'playtime', 'genres', 'platforms', 'backlog']) {
      const res = await agent.get(`/api/analytics/${endpoint}`);
      expect(res.status, `analytics/${endpoint}`).toBe(200);
    }
    const backlog = await agent.get('/api/analytics/backlog');
    expect(backlog.body.data.oldestUnplayedGames.length).toBeGreaterThanOrEqual(1);
  });

  it('merges duplicates through the MySQL-backed transaction', async () => {
    const catalog = new GameCatalogService();
    const libraryRepo = new LibraryRepository();
    const libraryService = new LibraryService();

    const source = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'mysql-merge-source',
        title: 'Merge Source Game',
        platform: 'epic',
        playtimeMinutes: 30,
        ownershipType: 'purchased',
      },
      2
    );
    const target = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'mysql-merge-target',
        title: 'Merge Target Game',
        platform: 'steam',
        playtimeMinutes: 60,
        ownershipType: 'purchased',
      },
      1
    );

    await libraryRepo.upsertOwnership({
      userId,
      gameId: source.id,
      platformId: 2,
      ownershipType: 'purchased',
      playtimeMinutes: 30,
    });
    await libraryRepo.upsertOwnership({
      userId,
      gameId: target.id,
      platformId: 1,
      ownershipType: 'purchased',
      playtimeMinutes: 60,
    });

    const merged = await libraryService.resolveDuplicate(userId, source.id, target.id, 'merge');
    expect(merged.action).toBe('merged');

    expect(await libraryRepo.getUserRowsForGame(userId, target.id)).toHaveLength(2);
    expect(await libraryRepo.getUserRowsForGame(userId, source.id)).toHaveLength(0);
  });

  it('imports an Epic CSV through preview and confirm on MySQL', async () => {
    const before = (await agent.get('/api/library')).body.data.total;
    const csv = 'title,ownership_type\nAlan Wake 2,free_giveaway\nControl,purchased';
    const preview = await agent
      .post('/api/library/import/epic/preview')
      .set('X-CSRF-Token', csrf)
      .attach('file', Buffer.from(csv), 'epic.csv');
    expect(preview.status).toBe(200);
    expect(preview.body.data.totalParsed).toBe(2);

    const confirmed = await agent
      .post('/api/library/import/epic')
      .set('X-CSRF-Token', csrf)
      .send({ items: preview.body.data.items });
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.data.imported).toBe(2);

    const library = await agent.get('/api/library');
    expect(library.body.data.total).toBe(before + 2);
  });

  it('keeps sessions and data across a database restart', async () => {
    // Leave a queued job behind to prove the queue survives the restart.
    const queuedGame = await new GameCatalogService().resolveOrCreateCanonicalGame(
      {
        externalId: 'restart-queue-1',
        title: 'Restart Queue Game',
        platform: 'epic',
        playtimeMinutes: 0,
        ownershipType: 'purchased',
      },
      2
    );
    await new LibraryRepository().upsertOwnership({
      userId,
      gameId: queuedGame.id,
      platformId: 2,
      ownershipType: 'purchased',
      playtimeMinutes: 0,
    });
    const engine = new PricingEngineService();
    await engine.enqueueGames([queuedGame.id]);

    const before = await agent.get('/api/library');
    expect(before.status).toBe(200);
    const totalBefore = before.body.data.total;

    await closeDatabase();
    await initDatabase();
    expect(getDb().getDriver()).toBe('mysql');

    // The session row survived, so the existing cookie still authenticates.
    const after = await agent.get('/api/library');
    expect(after.status).toBe(200);
    expect(after.body.data.total).toBe(totalBefore);

    const pending = await getDb().queryOne<{ count: number }>(
      "SELECT COUNT(*) AS count FROM price_enrichment_queue WHERE game_id = ? AND status = 'pending'",
      [queuedGame.id]
    );
    expect(Number(pending?.count)).toBe(1);
  });
});
