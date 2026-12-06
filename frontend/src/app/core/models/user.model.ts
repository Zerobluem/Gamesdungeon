export interface User {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  preferredCurrency: string;
  profileVisibility: 'private' | 'public';
  createdAt: string;
}

export interface UserStatistics {
  uniqueGames: number;
  totalCopies: number;
  totalPlaytimeMinutes: number;
  duplicateGamesCount: number;
  wishlistCount: number;
  connectedPlatformsCount: number;
  favoriteGames: Array<{
    gameId: string;
    title: string;
    coverImage: string | null;
    platform: 'steam' | 'epic';
    playtimeMinutes: number;
  }>;
}
