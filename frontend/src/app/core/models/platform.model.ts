export interface PlatformStatus {
  id: number;
  name: string;
  slug: 'steam' | 'epic';
  integrationType: string;
  connectionStatus: 'connected' | 'disconnected' | 'not_imported' | 'imported' | 'needs_review';
  externalId: string | null;
  externalUsername: string | null;
  externalAvatar: string | null;
  profileUrl: string | null;
  connectedAt: string | null;
  lastSyncedAt: string | null;
}

export interface SyncHistoryItem {
  id: string;
  platformId: number;
  platformName: string;
  platformSlug: string;
  status: 'in_progress' | 'success' | 'partial' | 'failed';
  gamesImported: number;
  gamesUpdated: number;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface PlatformsOverview {
  steamApiConfigured: boolean;
  platforms: PlatformStatus[];
  recentSyncs: SyncHistoryItem[];
}
