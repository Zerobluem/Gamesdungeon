import { getDb } from '../../config/database.js';
import { GameRepository } from '../../repositories/game.repository.js';
import { LibraryRepository, UserLibraryJoinedRow } from '../../repositories/library.repository.js';
import { PlatformRepository } from '../../repositories/platform.repository.js';
import { PriceRepository } from '../../repositories/price.repository.js';
import { SyncHistoryRepository } from '../../repositories/sync-history.repository.js';
import { GameImport, OwnershipType } from '../../types/game-import.types.js';
import { AppError } from '../../utils/app-error.js';
import { normalizeTitle, titleSimilarity } from '../../utils/title-normalizer.js';
import { EpicService } from '../platforms/epic/epic.service.js';
import { DuplicateMatcherService } from '../games/duplicate-matcher.service.js';
import { GameCatalogService, parseGenresJson } from '../games/game-catalog.service.js';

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
  copies: Array<{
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
  }>;
}

export interface LibraryQueryFilters {
  search?: string;
  platform?: 'steam' | 'epic' | 'all';
  genre?: string;
  ownershipType?: string;
  playedStatus?: 'all' | 'played' | 'unplayed';
  sortBy?: 'title' | 'playtime' | 'recent' | 'added';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export class LibraryService {
  constructor(
    private readonly libraryRepo = new LibraryRepository(),
    private readonly platformRepo = new PlatformRepository(),
    private readonly gameRepo = new GameRepository(),
    private readonly priceRepo = new PriceRepository(),
    private readonly syncHistoryRepo = new SyncHistoryRepository(),
    private readonly catalogService = new GameCatalogService(),
    private readonly epicService = new EpicService(),
    private readonly duplicateMatcher = new DuplicateMatcherService()
  ) {}

  async getUnifiedLibrary(userId: string, filters: LibraryQueryFilters = {}) {
    const rows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const gameIds = [...new Set(rows.map((r) => r.game_id))];
    const prices = await this.priceRepo.findBestPricesForGames(gameIds);

    const bestPriceByGame = new Map<string, { current: number; original: number }>();
    for (const p of prices) {
      const existing = bestPriceByGame.get(p.game_id);
      if (!existing || p.current_price < existing.current) {
        bestPriceByGame.set(p.game_id, {
          current: Number(p.current_price),
          original: Number(p.original_price),
        });
      }
    }

    const grouped = new Map<string, UserLibraryJoinedRow[]>();
    for (const row of rows) {
      const list = grouped.get(row.game_id) ?? [];
      list.push(row);
      grouped.set(row.game_id, list);
    }

    let items: UnifiedLibraryItem[] = [];
    for (const [gameId, copies] of grouped.entries()) {
      const head = copies[0];
      const hasKnownPlaytime = copies.some((c) => c.playtime_minutes !== null);
      const totalPlaytimeMinutes = hasKnownPlaytime
        ? copies.reduce((sum, c) => sum + (c.playtime_minutes ?? 0), 0)
        : null;
      const recentPlaytimeMinutes = copies.reduce(
        (sum, c) => sum + (c.recent_playtime_minutes ?? 0),
        0
      );
      const priceInfo = bestPriceByGame.get(gameId);

      items.push({
        gameId,
        title: head.title,
        editionTag: head.edition_tag,
        coverImage: head.cover_image,
        backgroundImage: head.background_image,
        releaseDate: head.release_date,
        developer: head.developer,
        publisher: head.publisher,
        genres: parseGenresJson(head.genres),
        metacriticScore: head.metacritic_score,
        totalPlaytimeMinutes,
        recentPlaytimeMinutes,
        isDuplicate: new Set(copies.map((c) => c.platform_id)).size > 1,
        estimatedCurrentPriceUsd: priceInfo?.current ?? null,
        estimatedRetailPriceUsd: priceInfo?.original ?? null,
        copies: copies.map((c) => ({
          userGameId: c.user_game_id,
          platformId: c.platform_id,
          platformName: c.platform_name,
          platformSlug: c.platform_slug,
          ownershipType: c.ownership_type,
          playtimeMinutes: c.playtime_minutes,
          recentPlaytimeMinutes: c.recent_playtime_minutes,
          installationStatus: c.installation_status,
          purchasePrice: c.purchase_price,
          purchaseCurrency: c.purchase_currency,
          acquiredAt: c.acquired_at,
          storeUrl: c.store_url,
        })),
      });
    }

    // Apply filters
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (i.developer && i.developer.toLowerCase().includes(q)) ||
          i.genres.some((g) => g.toLowerCase().includes(q))
      );
    }

    if (filters.platform && filters.platform !== 'all') {
      items = items.filter((i) => i.copies.some((c) => c.platformSlug === filters.platform));
    }

    if (filters.genre?.trim()) {
      const gLower = filters.genre.trim().toLowerCase();
      items = items.filter((i) => i.genres.some((g) => g.toLowerCase() === gLower));
    }

    if (filters.ownershipType && filters.ownershipType !== 'all') {
      items = items.filter((i) => i.copies.some((c) => c.ownershipType === filters.ownershipType));
    }

    if (filters.playedStatus === 'played') {
      items = items.filter((i) => (i.totalPlaytimeMinutes ?? 0) > 0);
    } else if (filters.playedStatus === 'unplayed') {
      items = items.filter((i) => (i.totalPlaytimeMinutes ?? 0) === 0);
    }

    // Sorting
    const dir = filters.sortDir === 'desc' ? -1 : 1;
    const sortBy = filters.sortBy || 'title';
    items.sort((a, b) => {
      if (sortBy === 'playtime') {
        return ((a.totalPlaytimeMinutes ?? -1) - (b.totalPlaytimeMinutes ?? -1)) * dir;
      }
      if (sortBy === 'recent') {
        return (a.recentPlaytimeMinutes - b.recentPlaytimeMinutes) * dir;
      }
      if (sortBy === 'added') {
        const aTime = a.copies[0]?.acquiredAt || '';
        const bTime = b.copies[0]?.acquiredAt || '';
        return aTime.localeCompare(bTime) * dir;
      }
      return a.title.localeCompare(b.title) * dir;
    });

    const allGenres = [
      ...new Set(items.flatMap((i) => i.genres)),
    ].sort((a, b) => a.localeCompare(b));

    const page = Math.max(filters.page ?? 1, 1);
    const pageSize = Math.min(Math.max(filters.pageSize ?? 24, 1), 100);
    const total = items.length;
    const paged = items.slice((page - 1) * pageSize, page * pageSize);

    return {
      items: paged,
      total,
      page,
      pageSize,
      availableGenres: allGenres,
    };
  }

  async importNormalizedBatch(
    userId: string,
    platformSlug: 'steam' | 'epic',
    imports: GameImport[],
    options?: { enrichExternal?: boolean }
  ): Promise<{ imported: number; updated: number; gameIds: string[] }> {
    const platform = await this.platformRepo.findBySlug(platformSlug);
    if (!platform) throw new AppError(500, 'PLATFORM_MISSING', `Platform ${platformSlug} not seeded.`);

    const db = getDb();
    let imported = 0;
    let updated = 0;
    const touchedGameIds: string[] = [];

    await db.withTransaction(async (tx) => {
      for (const item of imports) {
        const canonical = await this.catalogService.resolveOrCreateCanonicalGame(item, platform.id, {
          enrichExternal: false,
          tx,
        });
        const res = await this.libraryRepo.upsertOwnership(
          {
            userId,
            gameId: canonical.id,
            platformId: platform.id,
            ownershipType: item.ownershipType,
            playtimeMinutes: item.playtimeMinutes,
            recentPlaytimeMinutes: item.recentPlaytimeMinutes ?? null,
            installationStatus: item.installationStatus ?? 'unknown',
            acquiredAt: item.acquiredAt ?? null,
          },
          tx
        );
        if (res.action === 'inserted') imported++;
        else updated++;
        touchedGameIds.push(canonical.id);
      }
    });

    // Optional background metadata enrichment (capped to avoid long blocking)
    if (options?.enrichExternal) {
      const uniqueIds = [...new Set(touchedGameIds)].slice(0, 15);
      for (const gid of uniqueIds) {
        await this.catalogService.enrichGameMetadata(gid).catch(() => {});
      }
    }

    return { imported, updated, gameIds: [...new Set(touchedGameIds)] };
  }

  async previewEpicImport(userId: string, fileBuffer: Buffer, filename: string) {
    const parsed = this.epicService.parseImportFile(fileBuffer, filename);
    const catalog = await this.gameRepo.listAllCatalog({ limit: 500, offset: 0 });
    const existingRows = await this.libraryRepo.getAllUserLibraryRows(userId);
    const existingEpicIds = new Set(
      existingRows.filter((r) => r.platform_slug === 'epic').map((r) => r.game_id)
    );

    const previewItems = parsed.map((entry, idx) => {
      const norm = normalizeTitle(entry.title);
      const exactMatch = catalog.items.find(
        (c) =>
          c.normalized_title === norm.baseNormalized &&
          (c.edition_tag || null) === (norm.editionTag || null)
      );

      if (exactMatch) {
        return {
          rowIndex: idx,
          externalId: entry.externalId,
          title: entry.title,
          playtimeMinutes: entry.playtimeMinutes,
          ownershipType: entry.ownershipType,
          acquiredAt: entry.acquiredAt ?? null,
          matchStatus: 'matched_exact' as const,
          matchedGameId: exactMatch.id,
          matchedTitle: exactMatch.title,
          alreadyOwnedOnEpic: existingEpicIds.has(exactMatch.id),
          similarityScore: 1,
        };
      }

      let bestFuzzy: { id: string; title: string; score: number } | null = null;
      for (const c of catalog.items) {
        const score = titleSimilarity(norm.baseNormalized, c.normalized_title);
        if (score >= 0.78 && (!bestFuzzy || score > bestFuzzy.score)) {
          bestFuzzy = { id: c.id, title: c.title, score };
        }
      }

      if (bestFuzzy) {
        return {
          rowIndex: idx,
          externalId: entry.externalId,
          title: entry.title,
          playtimeMinutes: entry.playtimeMinutes,
          ownershipType: entry.ownershipType,
          acquiredAt: entry.acquiredAt ?? null,
          matchStatus: 'matched_fuzzy' as const,
          matchedGameId: bestFuzzy.id,
          matchedTitle: bestFuzzy.title,
          alreadyOwnedOnEpic: existingEpicIds.has(bestFuzzy.id),
          similarityScore: bestFuzzy.score,
        };
      }

      return {
        rowIndex: idx,
        externalId: entry.externalId,
        title: entry.title,
        playtimeMinutes: entry.playtimeMinutes,
        ownershipType: entry.ownershipType,
        acquiredAt: entry.acquiredAt ?? null,
        matchStatus: 'new_game' as const,
        matchedGameId: null,
        matchedTitle: null,
        alreadyOwnedOnEpic: false,
        similarityScore: 0,
      };
    });

    return {
      totalParsed: previewItems.length,
      needsReviewCount: previewItems.filter((p) => p.matchStatus === 'matched_fuzzy').length,
      items: previewItems,
    };
  }

  async confirmEpicImport(
    userId: string,
    items: Array<{
      externalId?: string;
      title: string;
      playtimeMinutes?: number | null;
      ownershipType: OwnershipType;
      acquiredAt?: string | null;
      matchedGameId?: string | null;
      coverImage?: string | null;
    }>
  ) {
    const epicPlatform = await this.platformRepo.findBySlug('epic');
    if (!epicPlatform) throw new AppError(500, 'PLATFORM_MISSING', 'Epic platform missing.');

    const syncId = await this.syncHistoryRepo.createLog({
      userId,
      platformId: epicPlatform.id,
      status: 'in_progress',
    });

    try {
      let imported = 0;
      let updated = 0;
      const db = getDb();

      await db.withTransaction(async (tx) => {
        for (const item of items) {
          const normalized = this.epicService.normalizeEntry(item);
          let gameId = item.matchedGameId ?? null;

          if (gameId) {
            const exists = await this.gameRepo.findById(gameId, tx);
            if (!exists) gameId = null;
          }

          if (!gameId) {
            const canonical = await this.catalogService.resolveOrCreateCanonicalGame(
              normalized,
              epicPlatform.id,
              { enrichExternal: false, tx }
            );
            gameId = canonical.id;
          } else if (normalized.externalId) {
            await this.gameRepo.linkPlatformId(
              gameId,
              epicPlatform.id,
              normalized.externalId,
              null,
              tx
            );
          }

          const res = await this.libraryRepo.upsertOwnership(
            {
              userId,
              gameId,
              platformId: epicPlatform.id,
              ownershipType: normalized.ownershipType,
              playtimeMinutes: normalized.playtimeMinutes,
              installationStatus: 'unknown',
              acquiredAt: normalized.acquiredAt ?? null,
            },
            tx
          );
          if (res.action === 'inserted') imported++;
          else updated++;
        }
      });

      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      await this.platformRepo.upsertLinkedAccount({
        userId,
        platformId: epicPlatform.id,
        connectionStatus: 'imported',
        lastSyncedAt: nowIso,
      });

      await this.syncHistoryRepo.completeLog(syncId, {
        status: 'success',
        gamesImported: imported,
        gamesUpdated: updated,
      });

      return { imported, updated, totalProcessed: imported + updated };
    } catch (err) {
      await this.syncHistoryRepo.completeLog(syncId, {
        status: 'failed',
        gamesImported: 0,
        gamesUpdated: 0,
        errorMessage: err instanceof Error ? err.message : 'Epic import failed.',
      });
      throw err;
    }
  }

  async addManualGame(
    userId: string,
    input: {
      title: string;
      platform: 'steam' | 'epic';
      externalId?: string;
      ownershipType: OwnershipType;
      playtimeMinutes?: number | null;
      installationStatus?: string;
      purchasePrice?: number | null;
      purchaseCurrency?: string | null;
      acquiredAt?: string | null;
      genres?: string[];
    }
  ) {
    const platform = await this.platformRepo.findBySlug(input.platform);
    if (!platform) throw new AppError(400, 'INVALID_PLATFORM', 'Unsupported platform.');

    const normalized: GameImport = {
      externalId:
        input.externalId ||
        `${input.platform}_manual_${input.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32)}`,
      title: input.title,
      platform: input.platform,
      playtimeMinutes: input.playtimeMinutes ?? null,
      ownershipType: input.ownershipType,
      installationStatus: (input.installationStatus as GameImport['installationStatus']) || 'unknown',
      acquiredAt: input.acquiredAt ?? null,
      metadata: input.genres ? { genres: input.genres } : undefined,
    };

    const canonical = await this.catalogService.resolveOrCreateCanonicalGame(
      normalized,
      platform.id,
      { enrichExternal: true }
    );

    const res = await this.libraryRepo.upsertOwnership({
      userId,
      gameId: canonical.id,
      platformId: platform.id,
      ownershipType: input.ownershipType,
      playtimeMinutes: input.playtimeMinutes ?? null,
      installationStatus: input.installationStatus ?? 'unknown',
      purchasePrice: input.purchasePrice ?? null,
      purchaseCurrency: input.purchaseCurrency ?? null,
      acquiredAt: input.acquiredAt ?? null,
    });

    if (input.platform === 'epic') {
      const existingEpicLink = await this.platformRepo.findLinkedAccount(userId, platform.id);
      if (!existingEpicLink || existingEpicLink.connection_status === 'not_imported') {
        await this.platformRepo.upsertLinkedAccount({
          userId,
          platformId: platform.id,
          connectionStatus: 'imported',
          lastSyncedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        });
      }
    }

    return { action: res.action, gameId: canonical.id };
  }

  async updateLibraryGame(
    userId: string,
    gameId: string,
    updates: {
      platformId?: number;
      ownershipType?: string;
      playtimeMinutes?: number | null;
      installationStatus?: string;
      purchasePrice?: number | null;
      purchaseCurrency?: string | null;
    }
  ) {
    const affected = await this.libraryRepo.updateUserGame(
      userId,
      gameId,
      updates.platformId,
      updates
    );
    if (affected === 0) {
      throw new AppError(404, 'LIBRARY_ENTRY_NOT_FOUND', 'Game ownership record not found.');
    }
    return this.catalogService.getGameDetailsForUser(userId, gameId);
  }

  async removeFromLibrary(userId: string, gameId: string, platformId: number) {
    const affected = await this.libraryRepo.deleteUserGamePlatform(userId, gameId, platformId);
    if (affected === 0) {
      throw new AppError(404, 'LIBRARY_ENTRY_NOT_FOUND', 'Game copy not found in your library.');
    }
  }

  async getDuplicates(userId: string) {
    const [rows, dismissed] = await Promise.all([
      this.libraryRepo.getAllUserLibraryRows(userId),
      this.libraryRepo.getDismissedDuplicatePairs(userId),
    ]);
    const detected = this.duplicateMatcher.detectDuplicates(rows, dismissed);
    const gameIds = detected.exactDuplicates.map((d) => d.gameId);
    const prices = await this.priceRepo.findBestPricesForGames(gameIds);

    const bestPriceByGame = new Map<string, number>();
    for (const p of prices) {
      const cur = bestPriceByGame.get(p.game_id);
      if (cur === undefined || Number(p.current_price) < cur) {
        bestPriceByGame.set(p.game_id, Number(p.current_price));
      }
    }

    const estimatedDuplicateValueUsd = detected.exactDuplicates.reduce((sum, d) => {
      const price = bestPriceByGame.get(d.gameId) ?? 0;
      const redundantCopies = Math.max(0, d.platforms.length - 1);
      return sum + price * redundantCopies;
    }, 0);

    return {
      totalDuplicatedGames: detected.exactDuplicates.length,
      potentialRedundantCopies: detected.exactDuplicates.reduce(
        (sum, d) => sum + Math.max(0, d.platforms.length - 1),
        0
      ),
      estimatedDuplicateValueUsd: Number(estimatedDuplicateValueUsd.toFixed(2)),
      exactDuplicates: detected.exactDuplicates,
      fuzzySuggestions: detected.fuzzySuggestions,
    };
  }

  async resolveDuplicate(
    userId: string,
    sourceGameId: string,
    targetGameId: string,
    action: 'merge' | 'dismiss'
  ) {
    if (sourceGameId === targetGameId) {
      throw new AppError(400, 'INVALID_MERGE', 'Cannot resolve a game with itself.');
    }

    const srcOwnership = await this.libraryRepo.getUserRowsForGame(userId, sourceGameId);
    const tgtOwnership = await this.libraryRepo.getUserRowsForGame(userId, targetGameId);
    if (srcOwnership.length === 0 || tgtOwnership.length === 0) {
      throw new AppError(404, 'GAMES_NOT_OWNED', 'Both games must exist in your library.');
    }

    if (action === 'dismiss') {
      await this.libraryRepo.recordDuplicateResolution(userId, sourceGameId, targetGameId, 'dismissed');
      return { action: 'dismissed' };
    }

    const db = getDb();
    await db.withTransaction(async (tx) => {
      await this.libraryRepo.mergeUserGameReferences(userId, sourceGameId, targetGameId, tx);
    });
    return { action: 'merged', targetGameId };
  }
}
