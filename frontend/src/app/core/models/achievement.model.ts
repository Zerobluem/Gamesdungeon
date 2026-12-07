export interface AchievementEntry {
  id: string;
  externalId: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  globalPercentage: number | null;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface AchievementGameGroup {
  gameId: string;
  title: string;
  coverImage: string | null;
  total: number;
  unlocked: number;
  completionPercentage: number;
  achievements: AchievementEntry[];
}

export interface AchievementsOverview {
  summary: {
    totalAchievements: number;
    unlockedAchievements: number;
    completionPercentage: number;
    gamesTracked: number;
    perfectGames: number;
  };
  games: AchievementGameGroup[];
}
