import { DbClient, getDb } from '../../config/database.js';
import { GameRow } from '../../models/game.model.js';
import { AchievementRepository } from '../../repositories/achievement.repository.js';
import { GameRepository } from '../../repositories/game.repository.js';
import { LibraryRepository } from '../../repositories/library.repository.js';
import { PriceRepository } from '../../repositories/price.repository.js';
import { GameImport } from '../../types/game-import.types.js';
import { AppError } from '../../utils/app-error.js';
import { normalizeTitle } from '../../utils/title-normalizer.js';
import { SteamApiClient } from '../platforms/steam/steam-api.client.js';
import { RawgClient } from './rawg.client.js';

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

export function parseGenresJson(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function toGameDto(row: GameRow): GameDto {
  return {
    id: row.id,
    title: row.title,
    normalizedTitle: row.normalized_title,
    editionTag: row.edition_tag,
    description: row.description,
    coverImage: row.cover_image,
    backgroundImage: row.background_image,
    releaseDate: row.release_date,
    developer: row.developer,
    publisher: row.publisher,
    genres: parseGenresJson(row.genres),
    rawgId: row.rawg_id,
    metacriticScore: row.metacritic_score,
    metadataSource: row.metadata_source,
    isManuallyEdited: Boolean(row.is_manually_edited),
  };
}

export class GameCatalogService {
  constructor(
    private readonly gameRepo = new GameRepository(),
    private readonly libraryRepo = new LibraryRepository(),
    private readonly priceRepo = new PriceRepository(),
    private readonly achievementRepo = new AchievementRepository(),
    private readonly rawgClient = new RawgClient(),
    private readonly steamApiClient = new SteamApiClient()
  ) {}

  async resolveOrCreateCanonicalGame(
    item: GameImport,
    platformId: number,
    options?: { enrichExternal?: boolean; tx?: DbClient }
  ): Promise<GameRow> {
    const db = options?.tx ?? getDb();

    // 1. Exact platform external ID mapping
    if (item.externalId) {
      const byExt = await this.gameRepo.findByPlatformExternalId(platformId, item.externalId, db);
      if (byExt) {
        return byExt;
      }
    }

    // 2. Edition-aware normalized title matching
    const norm = normalizeTitle(item.title);
    const byNorm = await this.gameRepo.findByNormalizedTitle(
      norm.baseNormalized,
      norm.editionTag,
      db
    );
    if (byNorm) {
      if (item.externalId) {
        const ownerId = await this.gameRepo.linkPlatformId(
          byNorm.id,
          platformId,
          item.externalId,
          item.storeUrl ?? null,
          db
        );
        if (ownerId !== byNorm.id) {
          return (await this.gameRepo.findById(ownerId, db)) ?? byNorm;
        }
      }
      return byNorm;
    }

    // 3. Create new canonical game record
    const genresFromMeta = Array.isArray(item.metadata?.genres)
      ? (item.metadata.genres as string[])
      : undefined;

    const created = await this.gameRepo.create(
      {
        title: item.title,
        normalizedTitle: norm.baseNormalized,
        editionTag: norm.editionTag,
        coverImage: item.coverImage ?? item.iconUrl ?? null,
        backgroundImage:
          typeof item.metadata?.headerImage === 'string' ? item.metadata.headerImage : null,
        genres: genresFromMeta,
        metadataSource: item.platform === 'steam' ? 'steam' : 'none',
      },
      db
    );

    if (item.externalId) {
      const ownerId = await this.gameRepo.linkPlatformId(
        created.id,
        platformId,
        item.externalId,
        item.storeUrl ?? null,
        db
      );
      if (ownerId !== created.id) {
        return (await this.gameRepo.findById(ownerId, db)) ?? created;
      }
    }

    if (options?.enrichExternal) {
      await this.enrichGameMetadata(created.id, item.platform === 'steam' ? item.externalId : undefined);
    }

    return (await this.gameRepo.findById(created.id, db)) ?? created;
  }

  async enrichGameMetadata(gameId: string, steamAppId?: string): Promise<GameRow | null> {
    const existing = await this.gameRepo.findById(gameId);
    if (!existing || existing.is_manually_edited) return existing;

    // Prefer RAWG when configured
    if (this.rawgClient.isConfigured()) {
      const rawg = await this.rawgClient.fetchBestMatchDetails(existing.title);
      if (rawg) {
        return this.gameRepo.updateMetadata(gameId, {
          description: rawg.description ?? existing.description,
          coverImage: existing.cover_image || rawg.coverImage,
          backgroundImage: existing.background_image || rawg.backgroundImage,
          releaseDate: rawg.releaseDate ?? existing.release_date,
          developer: rawg.developer ?? existing.developer,
          publisher: rawg.publisher ?? existing.publisher,
          genres: rawg.genres.length > 0 ? rawg.genres : parseGenresJson(existing.genres),
          rawgId: rawg.rawgId,
          metacriticScore: rawg.metacriticScore ?? existing.metacritic_score,
          metadataSource: 'rawg',
        });
      }
    }

    // Fallback to Steam Storefront appdetails when Steam AppID is known
    const resolvedSteamId =
      steamAppId ||
      (await this.gameRepo.getPlatformIdsForGame(gameId)).find((p) => p.platform_slug === 'steam')
        ?.external_game_id;

    if (resolvedSteamId) {
      const steamDetails = await this.steamApiClient.getStoreAppDetails(resolvedSteamId);
      if (steamDetails) {
        return this.gameRepo.updateMetadata(gameId, {
          description: steamDetails.description ?? existing.description,
          coverImage: existing.cover_image || steamDetails.coverImage || null,
          backgroundImage: steamDetails.backgroundImage || existing.background_image,
          releaseDate: steamDetails.releaseDate ?? existing.release_date,
          developer: steamDetails.developers?.join(', ') || existing.developer,
          publisher: steamDetails.publishers?.join(', ') || existing.publisher,
          genres:
            steamDetails.genres && steamDetails.genres.length > 0
              ? steamDetails.genres
              : parseGenresJson(existing.genres),
          metacriticScore: steamDetails.metacritic ?? existing.metacritic_score,
          metadataSource: 'steam',
        });
      }
    }

    return existing;
  }

  async listGames(options: { search?: string; genre?: string; page: number; pageSize: number }) {
    const limit = Math.min(Math.max(options.pageSize, 1), 100);
    const offset = (Math.max(options.page, 1) - 1) * limit;
    const result = await this.gameRepo.listAllCatalog({
      search: options.search,
      genre: options.genre,
      limit,
      offset,
    });
    return {
      items: result.items.map(toGameDto),
      total: result.total,
      page: Math.max(options.page, 1),
      pageSize: limit,
    };
  }

  async searchCatalogAndExternal(query: string) {
    const local = await this.gameRepo.listAllCatalog({ search: query, limit: 15, offset: 0 });
    const rawgResults = this.rawgClient.isConfigured() ? await this.rawgClient.searchGames(query, 6) : [];
    return {
      local: local.items.map(toGameDto),
      external: rawgResults,
      rawgConfigured: this.rawgClient.isConfigured(),
    };
  }

  async getGameDetailsForUser(userId: string, gameId: string) {
    const game = await this.gameRepo.findById(gameId);
    if (!game) {
      throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found in catalog.');
    }

    // Lazily enrich metadata if missing and not manually edited
    let enriched = game;
    if (!game.description && !game.is_manually_edited && game.metadata_source === 'none') {
      enriched = (await this.enrichGameMetadata(game.id)) ?? game;
    }

    const [platforms, ownership, prices, achievements] = await Promise.all([
      this.gameRepo.getPlatformIdsForGame(gameId),
      this.libraryRepo.getUserRowsForGame(userId, gameId),
      this.priceRepo.findPricesForGame(gameId),
      this.achievementRepo.getForUserAndGame(userId, gameId),
    ]);

    return {
      game: toGameDto(enriched),
      platforms: platforms.map((p) => ({
        platformId: p.platform_id,
        platformName: p.platform_name,
        platformSlug: p.platform_slug,
        externalGameId: p.external_game_id,
        storeUrl: p.store_url,
      })),
      ownership: ownership.map((o) => ({
        platformId: o.platform_id,
        platformName: o.platform_name,
        platformSlug: o.platform_slug,
        ownershipType: o.ownership_type,
        playtimeMinutes: o.playtime_minutes,
        recentPlaytimeMinutes: o.recent_playtime_minutes,
        installationStatus: o.installation_status,
        purchasePrice: o.purchase_price,
        purchaseCurrency: o.purchase_currency,
        acquiredAt: o.acquired_at,
        importedAt: o.imported_at,
      })),
      prices,
      achievements: achievements.map((a) => ({
        id: a.achievement_id,
        externalId: a.external_achievement_id,
        name: a.name,
        description: a.description,
        iconUrl: a.icon_url,
        globalPercentage: a.global_percentage,
        unlocked: Boolean(a.unlocked),
        unlockedAt: a.unlocked_at,
      })),
    };
  }

  async getPlatformsForGame(gameId: string) {
    const game = await this.gameRepo.findById(gameId);
    if (!game) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');
    return this.gameRepo.getPlatformIdsForGame(gameId);
  }

  async updateGameMetadataManually(
    userId: string,
    gameId: string,
    updates: {
      title?: string;
      description?: string | null;
      coverImage?: string | null;
      backgroundImage?: string | null;
      releaseDate?: string | null;
      developer?: string | null;
      publisher?: string | null;
      genres?: string[];
    }
  ): Promise<GameDto> {
    const existing = await this.gameRepo.findById(gameId);
    if (!existing) throw new AppError(404, 'GAME_NOT_FOUND', 'Game not found.');

    const ownership = await this.libraryRepo.getUserRowsForGame(userId, gameId);
    if (ownership.length === 0) {
      throw new AppError(
        403,
        'GAME_NOT_IN_LIBRARY',
        'You can only edit metadata for games in your own library.'
      );
    }

    const norm = updates.title ? normalizeTitle(updates.title) : null;
    const updated = await this.gameRepo.updateMetadata(gameId, {
      ...updates,
      ...(norm ? { normalizedTitle: norm.baseNormalized, editionTag: norm.editionTag } : {}),
      metadataSource: 'manual',
      isManuallyEdited: true,
    });
    return toGameDto(updated!);
  }
}
