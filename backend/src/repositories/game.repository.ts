import { randomUUID } from 'node:crypto';
import { DbClient, getDb } from '../config/database.js';
import { GamePlatformIdRow, GameRow } from '../models/game.model.js';

export class GameRepository {
  async findById(id: string, db: DbClient = getDb()): Promise<GameRow | null> {
    return db.queryOne<GameRow>('SELECT * FROM games WHERE id = ? LIMIT 1', [id]);
  }

  async findByPlatformExternalId(
    platformId: number,
    externalGameId: string,
    db: DbClient = getDb()
  ): Promise<GameRow | null> {
    return db.queryOne<GameRow>(
      `SELECT g.* FROM games g
       INNER JOIN game_platform_ids gpi ON gpi.game_id = g.id
       WHERE gpi.platform_id = ? AND gpi.external_game_id = ?
       LIMIT 1`,
      [platformId, externalGameId]
    );
  }

  async findByNormalizedTitle(
    normalizedTitle: string,
    editionTag: string | null,
    db: DbClient = getDb()
  ): Promise<GameRow | null> {
    if (editionTag) {
      const exact = await db.queryOne<GameRow>(
        'SELECT * FROM games WHERE normalized_title = ? AND edition_tag = ? LIMIT 1',
        [normalizedTitle, editionTag]
      );
      if (exact) return exact;
    } else {
      const base = await db.queryOne<GameRow>(
        'SELECT * FROM games WHERE normalized_title = ? AND (edition_tag IS NULL OR edition_tag = "") LIMIT 1',
        [normalizedTitle]
      );
      if (base) return base;
    }
    return null;
  }

  async findAllNormalizedCandidates(
    normalizedTitle: string,
    db: DbClient = getDb()
  ): Promise<GameRow[]> {
    return db.query<GameRow>('SELECT * FROM games WHERE normalized_title = ?', [normalizedTitle]);
  }

  async listAllCatalog(
    options: { search?: string; genre?: string; limit: number; offset: number },
    db: DbClient = getDb()
  ): Promise<{ items: GameRow[]; total: number }> {    const conditions: string[] = [];
    const params: unknown[] = [];

    if (options.search) {
      conditions.push('LOWER(title) LIKE ?');
      params.push(`%${options.search.toLowerCase()}%`);
    }
    if (options.genre) {
      conditions.push('LOWER(COALESCE(genres, "")) LIKE ?');
      params.push(`%${options.genre.toLowerCase()}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRow = await db.queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM games ${where}`,
      params
    );
    const items = await db.query<GameRow>(
      `SELECT * FROM games ${where} ORDER BY title ASC LIMIT ? OFFSET ?`,
      [...params, options.limit, options.offset]
    );
    return { items, total: Number(countRow?.total ?? 0) };
  }

  /** Loads the complete catalog in bounded pages (used for import matching). */
  async listEntireCatalog(db: DbClient = getDb()): Promise<GameRow[]> {
    const pageSize = 500;
    const all: GameRow[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const page = await this.listAllCatalog({ limit: pageSize, offset }, db);
      all.push(...page.items);
      if (page.items.length < pageSize) return all;
    }
  }

  async create(
    data: {
      title: string;
      normalizedTitle: string;
      editionTag?: string | null;
      description?: string | null;
      coverImage?: string | null;
      backgroundImage?: string | null;
      releaseDate?: string | null;
      developer?: string | null;
      publisher?: string | null;
      genres?: string[];
      rawgId?: number | null;
      metacriticScore?: number | null;
      metadataSource?: GameRow['metadata_source'];
    },
    db: DbClient = getDb()
  ): Promise<GameRow> {
    const id = randomUUID();
    await db.execute(
      `INSERT INTO games
       (id, title, normalized_title, edition_tag, description, cover_image, background_image,
        release_date, developer, publisher, genres, rawg_id, metacritic_score, metadata_source, metadata_updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        data.title,
        data.normalizedTitle,
        data.editionTag ?? null,
        data.description ?? null,
        data.coverImage ?? null,
        data.backgroundImage ?? null,
        data.releaseDate ?? null,
        data.developer ?? null,
        data.publisher ?? null,
        data.genres ? JSON.stringify(data.genres) : null,
        data.rawgId ?? null,
        data.metacriticScore ?? null,
        data.metadataSource ?? 'none',
      ]
    );
    return (await this.findById(id, db))!;
  }

  async updateMetadata(
    id: string,
    updates: {
      title?: string;
      normalizedTitle?: string;
      editionTag?: string | null;
      description?: string | null;
      coverImage?: string | null;
      backgroundImage?: string | null;
      releaseDate?: string | null;
      developer?: string | null;
      publisher?: string | null;
      genres?: string[];
      rawgId?: number | null;
      metacriticScore?: number | null;
      metadataSource?: GameRow['metadata_source'];
      isManuallyEdited?: boolean;
    },
    db: DbClient = getDb()
  ): Promise<GameRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];

    if (updates.title !== undefined) {
      sets.push('title = ?');
      params.push(updates.title);
    }
    if (updates.normalizedTitle !== undefined) {
      sets.push('normalized_title = ?');
      params.push(updates.normalizedTitle);
    }
    if (updates.editionTag !== undefined) {
      sets.push('edition_tag = ?');
      params.push(updates.editionTag);
    }
    if (updates.description !== undefined) {
      sets.push('description = ?');
      params.push(updates.description);
    }
    if (updates.coverImage !== undefined) {
      sets.push('cover_image = ?');
      params.push(updates.coverImage || null);
    }
    if (updates.backgroundImage !== undefined) {
      sets.push('background_image = ?');
      params.push(updates.backgroundImage || null);
    }
    if (updates.releaseDate !== undefined) {
      sets.push('release_date = ?');
      params.push(updates.releaseDate);
    }
    if (updates.developer !== undefined) {
      sets.push('developer = ?');
      params.push(updates.developer);
    }
    if (updates.publisher !== undefined) {
      sets.push('publisher = ?');
      params.push(updates.publisher);
    }
    if (updates.genres !== undefined) {
      sets.push('genres = ?');
      params.push(JSON.stringify(updates.genres));
    }
    if (updates.rawgId !== undefined) {
      sets.push('rawg_id = ?');
      params.push(updates.rawgId);
    }
    if (updates.metacriticScore !== undefined) {
      sets.push('metacritic_score = ?');
      params.push(updates.metacriticScore);
    }
    if (updates.metadataSource !== undefined) {
      sets.push('metadata_source = ?');
      params.push(updates.metadataSource);
    }
    if (updates.isManuallyEdited !== undefined) {
      sets.push('is_manually_edited = ?');
      params.push(updates.isManuallyEdited ? 1 : 0);
    }

    if (sets.length === 0) return this.findById(id, db);
    sets.push('metadata_updated_at = CURRENT_TIMESTAMP', 'updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    await db.execute(`UPDATE games SET ${sets.join(', ')} WHERE id = ?`, params);
    return this.findById(id, db);
  }

  /**
   * Ensures the (platform, external id) pair maps to a canonical game.
   * Returns the canonical game id that actually owns the mapping: when the
   * external id already belongs to another game, that game wins instead of
   * silently dropping the link.
   */
  async linkPlatformId(
    gameId: string,
    platformId: number,
    externalGameId: string,
    storeUrl: string | null = null,
    db: DbClient = getDb()
  ): Promise<string> {
    const existingByExternal = await db.queryOne<GamePlatformIdRow>(
      'SELECT * FROM game_platform_ids WHERE platform_id = ? AND external_game_id = ? LIMIT 1',
      [platformId, externalGameId]
    );
    if (existingByExternal) {
      if (existingByExternal.game_id !== gameId) {
        console.warn(
          `[GameVault] ${externalGameId} on platform ${platformId} is already mapped to game ${existingByExternal.game_id}; keeping the existing mapping.`
        );
      }
      return existingByExternal.game_id;
    }

    const existingByGame = await db.queryOne<GamePlatformIdRow>(
      'SELECT * FROM game_platform_ids WHERE game_id = ? AND platform_id = ? LIMIT 1',
      [gameId, platformId]
    );
    if (existingByGame) {
      if (existingByGame.external_game_id !== externalGameId) {
        console.warn(
          `[GameVault] Game ${gameId} already has platform ${platformId} mapped to ${existingByGame.external_game_id}; ignoring ${externalGameId}.`
        );
      }
      return gameId;
    }

    await db.execute(
      `INSERT INTO game_platform_ids (id, game_id, platform_id, external_game_id, store_url)
       VALUES (?, ?, ?, ?, ?)`,
      [randomUUID(), gameId, platformId, externalGameId, storeUrl]
    );
    return gameId;
  }

  async getPlatformIdsForGame(
    gameId: string,
    db: DbClient = getDb()
  ): Promise<Array<GamePlatformIdRow & { platform_name: string; platform_slug: string }>> {
    return db.query(
      `SELECT gpi.*, p.name AS platform_name, p.slug AS platform_slug
       FROM game_platform_ids gpi
       INNER JOIN platforms p ON p.id = gpi.platform_id
       WHERE gpi.game_id = ?`,
      [gameId]
    );
  }
}
