import { AchievementRepository } from '../../repositories/achievement.repository.js';

export interface AchievementGameGroup {
  gameId: string;
  title: string;
  coverImage: string | null;
  total: number;
  unlocked: number;
  completionPercentage: number;
  achievements: Array<{
    id: string;
    externalId: string;
    name: string;
    description: string | null;
    iconUrl: string | null;
    globalPercentage: number | null;
    unlocked: boolean;
    unlockedAt: string | null;
  }>;
}

export class AchievementService {
  constructor(private readonly achievementRepo = new AchievementRepository()) {}

  async getOverview(userId: string): Promise<{
    summary: {
      totalAchievements: number;
      unlockedAchievements: number;
      completionPercentage: number;
      gamesTracked: number;
      perfectGames: number;
    };
    games: AchievementGameGroup[];
  }> {
    const rows = await this.achievementRepo.listForUser(userId);

    const byGame = new Map<string, AchievementGameGroup>();
    for (const row of rows) {
      const group = byGame.get(row.game_id) ?? {
        gameId: row.game_id,
        title: row.game_title,
        coverImage: row.cover_image,
        total: 0,
        unlocked: 0,
        completionPercentage: 0,
        achievements: [],
      };

      const unlocked = Boolean(row.unlocked);
      group.total += 1;
      if (unlocked) group.unlocked += 1;
      group.achievements.push({
        id: row.achievement_id,
        externalId: row.external_achievement_id,
        name: row.name,
        description: row.description,
        iconUrl: row.icon_url,
        globalPercentage: row.global_percentage,
        unlocked,
        unlockedAt: row.unlocked_at,
      });
      byGame.set(row.game_id, group);
    }

    const games = [...byGame.values()].map((group) => ({
      ...group,
      completionPercentage:
        group.total > 0 ? Number(((group.unlocked / group.total) * 100).toFixed(1)) : 0,
    }));
    games.sort((a, b) => b.completionPercentage - a.completionPercentage || a.title.localeCompare(b.title));

    const unlockedAchievements = rows.filter((row) => Boolean(row.unlocked)).length;

    return {
      summary: {
        totalAchievements: rows.length,
        unlockedAchievements,
        completionPercentage:
          rows.length > 0
            ? Number(((unlockedAchievements / rows.length) * 100).toFixed(1))
            : 0,
        gamesTracked: games.length,
        perfectGames: games.filter((g) => g.total > 0 && g.unlocked === g.total).length,
      },
      games,
    };
  }
}
