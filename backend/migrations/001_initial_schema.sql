-- 001_initial_schema.sql
-- GameVault MySQL 8.0 Schema

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  avatar_url VARCHAR(512) NULL,
  preferred_currency CHAR(3) NOT NULL DEFAULT 'USD',
  profile_visibility ENUM('private', 'public') NOT NULL DEFAULT 'private',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platforms (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(50) NOT NULL,
  logo_url VARCHAR(512) NULL,
  integration_type ENUM('oauth_openid', 'manual_import', 'api_key') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_platforms_slug (slug),
  UNIQUE KEY uq_platforms_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS linked_accounts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  platform_id INT UNSIGNED NOT NULL,
  external_id VARCHAR(128) NULL,
  external_username VARCHAR(150) NULL,
  external_avatar VARCHAR(512) NULL,
  profile_url VARCHAR(512) NULL,
  connection_status ENUM('connected', 'disconnected', 'not_imported', 'imported', 'needs_review') NOT NULL DEFAULT 'disconnected',
  connected_at TIMESTAMP NULL,
  last_synced_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_linked_accounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_linked_accounts_platform FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_user_platform (user_id, platform_id),
  UNIQUE KEY uq_platform_external_id (platform_id, external_id),
  INDEX idx_linked_accounts_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS games (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  normalized_title VARCHAR(255) NOT NULL,
  edition_tag VARCHAR(100) NULL,
  description TEXT NULL,
  cover_image VARCHAR(512) NULL,
  background_image VARCHAR(512) NULL,
  release_date DATE NULL,
  developer VARCHAR(255) NULL,
  publisher VARCHAR(255) NULL,
  genres JSON NULL,
  rawg_id INT UNSIGNED NULL,
  metacritic_score TINYINT UNSIGNED NULL,
  metadata_source ENUM('rawg', 'steam', 'manual', 'none') NOT NULL DEFAULT 'none',
  is_manually_edited BOOLEAN NOT NULL DEFAULT FALSE,
  metadata_updated_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_games_rawg_id (rawg_id),
  INDEX idx_games_normalized_title (normalized_title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_platform_ids (
  id CHAR(36) PRIMARY KEY,
  game_id CHAR(36) NOT NULL,
  platform_id INT UNSIGNED NOT NULL,
  external_game_id VARCHAR(128) NOT NULL,
  store_url VARCHAR(512) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gpi_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT fk_gpi_platform FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_platform_external_game (platform_id, external_game_id),
  UNIQUE KEY uq_game_platform (game_id, platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_games (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  game_id CHAR(36) NOT NULL,
  platform_id INT UNSIGNED NOT NULL,
  ownership_type ENUM('purchased', 'free_giveaway', 'free_to_play', 'subscription', 'manual', 'unknown') NOT NULL DEFAULT 'unknown',
  playtime_minutes INT UNSIGNED NULL,
  recent_playtime_minutes INT UNSIGNED NULL,
  installation_status ENUM('installed', 'not_installed', 'unknown') NOT NULL DEFAULT 'unknown',
  purchase_price DECIMAL(10, 2) NULL,
  purchase_currency CHAR(3) NULL,
  acquired_at DATE NULL,
  imported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_user_games_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_games_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_games_platform FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_user_game_platform (user_id, game_id, platform_id),
  INDEX idx_user_games_user (user_id),
  INDEX idx_user_games_game (game_id),
  INDEX idx_user_games_playtime (user_id, playtime_minutes)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_prices (
  id CHAR(36) PRIMARY KEY,
  game_id CHAR(36) NOT NULL,
  store VARCHAR(50) NOT NULL,
  region VARCHAR(10) NOT NULL DEFAULT 'US',
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  current_price DECIMAL(10, 2) NOT NULL,
  original_price DECIMAL(10, 2) NOT NULL,
  discount_percentage TINYINT UNSIGNED NOT NULL DEFAULT 0,
  price_url VARCHAR(512) NULL,
  source ENUM('cheapshark', 'steam_store', 'manual') NOT NULL DEFAULT 'cheapshark',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_game_prices_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE KEY uq_game_store_region (game_id, store, region),
  INDEX idx_game_prices_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS currency_rates (
  base_currency CHAR(3) NOT NULL DEFAULT 'USD',
  target_currency CHAR(3) NOT NULL,
  rate DECIMAL(14, 6) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (base_currency, target_currency)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS wishlist (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  game_id CHAR(36) NOT NULL,
  target_price DECIMAL(10, 2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wishlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wishlist_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE KEY uq_wishlist_user_game (user_id, game_id),
  INDEX idx_wishlist_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS game_achievements (
  id CHAR(36) PRIMARY KEY,
  game_id CHAR(36) NOT NULL,
  external_achievement_id VARCHAR(128) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  icon_url VARCHAR(512) NULL,
  global_percentage DECIMAL(5, 2) NULL,
  CONSTRAINT fk_game_ach_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE KEY uq_game_achievement (game_id, external_achievement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_achievements (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  game_id CHAR(36) NOT NULL,
  achievement_id CHAR(36) NOT NULL,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMP NULL,
  CONSTRAINT fk_user_ach_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_ach_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_ach_def FOREIGN KEY (achievement_id) REFERENCES game_achievements(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_achievement (user_id, achievement_id),
  INDEX idx_user_ach_user_game (user_id, game_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_history (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  platform_id INT UNSIGNED NOT NULL,
  status ENUM('in_progress', 'success', 'partial', 'failed') NOT NULL,
  games_imported INT UNSIGNED NOT NULL DEFAULT 0,
  games_updated INT UNSIGNED NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  CONSTRAINT fk_sync_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_sync_platform FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  INDEX idx_sync_user_started (user_id, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS duplicate_resolutions (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  source_game_id CHAR(36) NOT NULL,
  target_game_id CHAR(36) NOT NULL,
  resolution ENUM('merged', 'dismissed') NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dup_res_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_dup_res_src FOREIGN KEY (source_game_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT fk_dup_res_tgt FOREIGN KEY (target_game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE KEY uq_dup_pair (user_id, source_game_id, target_game_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
