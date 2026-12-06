-- 002_seed_platforms.sql
INSERT INTO platforms (id, name, slug, integration_type)
VALUES
  (1, 'Steam', 'steam', 'oauth_openid'),
  (2, 'Epic Games Store', 'epic', 'manual_import')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  integration_type = VALUES(integration_type);
