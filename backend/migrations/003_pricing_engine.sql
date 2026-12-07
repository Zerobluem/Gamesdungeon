-- 003_pricing_engine.sql
-- Multi-provider pricing: provenance, confidence, status, background queue, provider health.

ALTER TABLE game_prices
  MODIFY COLUMN source ENUM('cheapshark', 'steam_store', 'manual', 'egdata', 'itad') NOT NULL DEFAULT 'cheapshark',
  ADD COLUMN match_confidence DECIMAL(3, 2) NOT NULL DEFAULT 1.00,
  ADD COLUMN match_method VARCHAR(32) NOT NULL DEFAULT 'legacy',
  ADD COLUMN status ENUM('available', 'free_to_play', 'delisted', 'unavailable', 'unknown', 'pending') NOT NULL DEFAULT 'available',
  ADD COLUMN provider_game_ref VARCHAR(128) NULL;

CREATE TABLE IF NOT EXISTS price_enrichment_queue (
  game_id CHAR(36) PRIMARY KEY,
  status ENUM('pending', 'processing', 'done', 'failed', 'needs_review') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  next_attempt_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_price_queue_game FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  INDEX idx_price_queue_status (status, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_provider_health (
  provider VARCHAR(32) PRIMARY KEY,
  last_success_at TIMESTAMP NULL,
  last_failure_at TIMESTAMP NULL,
  last_error TEXT NULL,
  consecutive_failures INT UNSIGNED NOT NULL DEFAULT 0,
  total_successes INT UNSIGNED NOT NULL DEFAULT 0,
  total_failures INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
