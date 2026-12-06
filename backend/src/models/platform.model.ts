export interface PlatformRow {
  id: number;
  name: string;
  slug: 'steam' | 'epic';
  logo_url: string | null;
  integration_type: 'oauth_openid' | 'manual_import' | 'api_key';
}

export interface LinkedAccountRow {
  id: string;
  user_id: string;
  platform_id: number;
  external_id: string | null;
  external_username: string | null;
  external_avatar: string | null;
  profile_url: string | null;
  connection_status: 'connected' | 'disconnected' | 'not_imported' | 'imported' | 'needs_review';
  connected_at: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SyncHistoryRow {
  id: string;
  user_id: string;
  platform_id: number;
  status: 'in_progress' | 'success' | 'partial' | 'failed';
  games_imported: number;
  games_updated: number;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}
