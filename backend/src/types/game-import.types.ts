export type OwnershipType =
  | 'purchased'
  | 'free_giveaway'
  | 'free_to_play'
  | 'subscription'
  | 'manual'
  | 'unknown';

export type InstallationStatus = 'installed' | 'not_installed' | 'unknown';

export interface GameImport {
  externalId: string;
  title: string;
  platform: 'steam' | 'epic';
  playtimeMinutes: number | null;
  recentPlaytimeMinutes?: number | null;
  iconUrl?: string | null;
  coverImage?: string | null;
  storeUrl?: string | null;
  ownershipType: OwnershipType;
  installationStatus?: InstallationStatus;
  acquiredAt?: string | null;
  metadata?: Record<string, unknown>;
}

export interface PlatformAdapter {
  readonly platformSlug: 'steam' | 'epic';
  normalizeEntry(raw: unknown): GameImport;
}
