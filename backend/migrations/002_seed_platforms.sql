-- 002_seed_platforms.sql
-- INSERT IGNORE keeps this idempotent on every MySQL 8.x version
-- (VALUES() in ON DUPLICATE KEY UPDATE is deprecated/removed in newer releases).
INSERT IGNORE INTO platforms (id, name, slug, integration_type)
VALUES
  (1, 'Steam', 'steam', 'oauth_openid'),
  (2, 'Epic Games Store', 'epic', 'manual_import');
