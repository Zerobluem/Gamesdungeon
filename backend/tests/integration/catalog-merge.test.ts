import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, getDb, initDatabase } from '../../src/config/database.js';
import { AchievementRepository } from '../../src/repositories/achievement.repository.js';
import { LibraryRepository } from '../../src/repositories/library.repository.js';
import { WishlistRepository } from '../../src/repositories/wishlist.repository.js';
import { AuthService } from '../../src/services/auth/auth.service.js';
import { AchievementService } from '../../src/services/achievements/achievement.service.js';
import { GameCatalogService } from '../../src/services/games/game-catalog.service.js';
import { LibraryService } from '../../src/services/library/library.service.js';

describe('Catalog mapping and duplicate merge integrity', () => {
  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('keeps a single canonical owner per platform external id', async () => {
    const catalog = new GameCatalogService();

    const first = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'shared-external-id',
        title: 'Shared Game',
        platform: 'steam',
        playtimeMinutes: 10,
        ownershipType: 'purchased',
      },
      1
    );

    const second = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'shared-external-id',
        title: 'A Completely Different Title',
        platform: 'steam',
        playtimeMinutes: 5,
        ownershipType: 'purchased',
      },
      1
    );

    expect(second.id).toBe(first.id);
  });

  it('moves ownership, wishlist and achievement references when merging duplicates', async () => {
    const auth = new AuthService();
    const { user } = await auth.register({
      username: 'merge_user',
      email: 'merge@example.com',
      password: 'Password123!',
    });

    const catalog = new GameCatalogService();
    const library = new LibraryService();
    const libraryRepo = new LibraryRepository();
    const wishlistRepo = new WishlistRepository();
    const achievementRepo = new AchievementRepository();

    const source = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'merge-source-1',
        title: 'Space Adventure Deluxe',
        platform: 'epic',
        playtimeMinutes: 30,
        ownershipType: 'purchased',
      },
      2
    );
    const target = await catalog.resolveOrCreateCanonicalGame(
      {
        externalId: 'merge-target-1',
        title: 'Space Adventure',
        platform: 'steam',
        playtimeMinutes: 60,
        ownershipType: 'purchased',
      },
      1
    );

    await libraryRepo.upsertOwnership({
      userId: user.id,
      gameId: source.id,
      platformId: 2,
      ownershipType: 'purchased',
      playtimeMinutes: 30,
    });
    await libraryRepo.upsertOwnership({
      userId: user.id,
      gameId: target.id,
      platformId: 1,
      ownershipType: 'purchased',
      playtimeMinutes: 60,
    });
    await wishlistRepo.upsert({
      userId: user.id,
      gameId: source.id,
      targetPrice: 10,
      currency: 'USD',
    });

    const achievementId = await achievementRepo.upsertGameAchievement({
      gameId: source.id,
      externalAchievementId: 'first-steps',
      name: 'First Steps',
    });
    await achievementRepo.upsertUserAchievement({
      userId: user.id,
      gameId: source.id,
      achievementId,
      unlocked: true,
      unlockedAt: null,
    });

    const result = await library.resolveDuplicate(user.id, source.id, target.id, 'merge');
    expect(result.action).toBe('merged');

    const db = getDb();
    const sourceWish = await db.queryOne('SELECT id FROM wishlist WHERE game_id = ?', [source.id]);
    const targetWish = await db.queryOne('SELECT id FROM wishlist WHERE game_id = ?', [target.id]);
    expect(sourceWish).toBeNull();
    expect(targetWish).not.toBeNull();

    const achievement = await db.queryOne<{ game_id: string }>(
      'SELECT game_id FROM user_achievements WHERE user_id = ?',
      [user.id]
    );
    expect(achievement?.game_id).toBe(target.id);

    const targetCopies = await libraryRepo.getUserRowsForGame(user.id, target.id);
    expect(targetCopies).toHaveLength(2);
    const sourceCopies = await libraryRepo.getUserRowsForGame(user.id, source.id);
    expect(sourceCopies).toHaveLength(0);

    const overview = await new AchievementService().getOverview(user.id);
    expect(overview.summary.totalAchievements).toBe(1);
    expect(overview.summary.unlockedAchievements).toBe(1);
    expect(overview.games[0].gameId).toBe(target.id);
  });
});
