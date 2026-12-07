import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import { env } from './env.js';
import { EMBEDDED_DB_PATH, MIGRATIONS_DIR } from './paths.js';

export type DbDriver = 'mysql' | 'embedded-sql';

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ affectedRows: number }>;
  withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  getDriver(): DbDriver;
}

let mysqlPool: Pool | null = null;
let sqlJsDb: SqlJsDatabase | null = null;
let sqlJsFilePath: string | null = null;
let activeDriver: DbDriver = 'embedded-sql';
let initialized = false;

const EMBEDDED_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  avatar_url TEXT NULL,
  preferred_currency TEXT NOT NULL DEFAULT 'USD',
  profile_visibility TEXT NOT NULL DEFAULT 'private',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT NULL,
  integration_type TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at INTEGER NOT NULL,
  revoked_at TEXT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expiry ON user_sessions(expires_at);

CREATE TABLE IF NOT EXISTS linked_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  platform_id INTEGER NOT NULL,
  external_id TEXT NULL,
  external_username TEXT NULL,
  external_avatar TEXT NULL,
  profile_url TEXT NULL,
  connection_status TEXT NOT NULL DEFAULT 'disconnected',
  connected_at TEXT NULL,
  last_synced_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE (user_id, platform_id),
  UNIQUE (platform_id, external_id)
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  normalized_title TEXT NOT NULL,
  edition_tag TEXT NULL,
  description TEXT NULL,
  cover_image TEXT NULL,
  background_image TEXT NULL,
  release_date TEXT NULL,
  developer TEXT NULL,
  publisher TEXT NULL,
  genres TEXT NULL,
  rawg_id INTEGER NULL UNIQUE,
  metacritic_score INTEGER NULL,
  metadata_source TEXT NOT NULL DEFAULT 'none',
  is_manually_edited INTEGER NOT NULL DEFAULT 0,
  metadata_updated_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_games_normalized_title ON games(normalized_title);

CREATE TABLE IF NOT EXISTS game_platform_ids (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  platform_id INTEGER NOT NULL,
  external_game_id TEXT NOT NULL,
  store_url TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE (platform_id, external_game_id),
  UNIQUE (game_id, platform_id)
);

CREATE TABLE IF NOT EXISTS user_games (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  platform_id INTEGER NOT NULL,
  ownership_type TEXT NOT NULL DEFAULT 'unknown',
  playtime_minutes INTEGER NULL,
  recent_playtime_minutes INTEGER NULL,
  installation_status TEXT NOT NULL DEFAULT 'unknown',
  purchase_price REAL NULL,
  purchase_currency TEXT NULL,
  acquired_at TEXT NULL,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT,
  UNIQUE (user_id, game_id, platform_id)
);

CREATE INDEX IF NOT EXISTS idx_user_games_user ON user_games(user_id);
CREATE INDEX IF NOT EXISTS idx_user_games_game ON user_games(game_id);

CREATE TABLE IF NOT EXISTS game_prices (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  store TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'US',
  currency TEXT NOT NULL DEFAULT 'USD',
  current_price REAL NOT NULL,
  original_price REAL NOT NULL,
  discount_percentage INTEGER NOT NULL DEFAULT 0,
  price_url TEXT NULL,
  source TEXT NOT NULL DEFAULT 'cheapshark',
  match_confidence REAL NOT NULL DEFAULT 1,
  match_method TEXT NOT NULL DEFAULT 'legacy',
  status TEXT NOT NULL DEFAULT 'available',
  provider_game_ref TEXT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE (game_id, store, region)
);

CREATE TABLE IF NOT EXISTS currency_rates (
  base_currency TEXT NOT NULL DEFAULT 'USD',
  target_currency TEXT NOT NULL,
  rate REAL NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (base_currency, target_currency)
);

CREATE TABLE IF NOT EXISTS wishlist (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  target_price REAL NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE (user_id, game_id)
);

CREATE TABLE IF NOT EXISTS game_achievements (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  external_achievement_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NULL,
  icon_url TEXT NULL,
  global_percentage REAL NULL,
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE (game_id, external_achievement_id)
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  achievement_id TEXT NOT NULL,
  unlocked INTEGER NOT NULL DEFAULT 0,
  unlocked_at TEXT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (achievement_id) REFERENCES game_achievements(id) ON DELETE CASCADE,
  UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS sync_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  platform_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  games_imported INTEGER NOT NULL DEFAULT 0,
  games_updated INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS duplicate_resolutions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  source_game_id TEXT NOT NULL,
  target_game_id TEXT NOT NULL,
  resolution TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (source_game_id) REFERENCES games(id) ON DELETE CASCADE,
  FOREIGN KEY (target_game_id) REFERENCES games(id) ON DELETE CASCADE,
  UNIQUE (user_id, source_game_id, target_game_id)
);

CREATE TABLE IF NOT EXISTS price_enrichment_queue (
  game_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NULL,
  next_attempt_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_price_queue_status ON price_enrichment_queue(status, next_attempt_at);

CREATE TABLE IF NOT EXISTS pricing_provider_health (
  provider TEXT PRIMARY KEY,
  last_success_at TEXT NULL,
  last_failure_at TEXT NULL,
  last_error TEXT NULL,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  total_successes INTEGER NOT NULL DEFAULT 0,
  total_failures INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO platforms (id, name, slug, integration_type) VALUES
  (1, 'Steam', 'steam', 'oauth_openid'),
  (2, 'Epic Games Store', 'epic', 'manual_import');
`;

function persistEmbeddedDb() {
  if (!sqlJsDb || !sqlJsFilePath) return;
  const dir = path.dirname(sqlJsFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const binary = sqlJsDb.export();
  fs.writeFileSync(sqlJsFilePath, Buffer.from(binary));
}

function normalizeSqlParams(params: unknown[] = []): (string | number | Buffer | null)[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (p instanceof Date) return p.toISOString().slice(0, 19).replace('T', ' ');
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string' || Buffer.isBuffer(p)) return p;
    return String(p);
  });
}

function createMysqlClient(connOrPool: Pool | PoolConnection): DbClient {
  const client: DbClient = {
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const [rows] = await connOrPool.execute<RowDataPacket[]>(sql, normalizeSqlParams(params));
      return rows as T[];
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const rows = await client.query<T>(sql, params);
      return rows[0] ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ affectedRows: number }> {
      const [result] = await connOrPool.execute<ResultSetHeader>(sql, normalizeSqlParams(params));
      return { affectedRows: result.affectedRows ?? 0 };
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if ('getConnection' in connOrPool) {
        const conn = await connOrPool.getConnection();
        try {
          await conn.beginTransaction();
          const txClient = createMysqlClient(conn);
          const result = await fn(txClient);
          await conn.commit();
          return result;
        } catch (err) {
          await conn.rollback();
          throw err;
        } finally {
          conn.release();
        }
      }
      return fn(client);
    },
    getDriver() {
      return 'mysql';
    },
  };
  return client;
}

function createSqlJsClient(dbInstance: SqlJsDatabase, insideTx = false): DbClient {
  const client: DbClient = {
    async query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = dbInstance.prepare(sql);
      try {
        stmt.bind(normalizeSqlParams(params));
        const rows: T[] = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject() as T);
        }
        return rows;
      } finally {
        stmt.free();
      }
    },
    async queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
      const rows = await client.query<T>(sql, params);
      return rows[0] ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ affectedRows: number }> {
      dbInstance.run(sql, normalizeSqlParams(params));
      const affectedRows = dbInstance.getRowsModified();
      if (!insideTx) {
        persistEmbeddedDb();
      }
      return { affectedRows };
    },
    async withTransaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (insideTx) {
        return fn(client);
      }
      dbInstance.run('BEGIN TRANSACTION');
      try {
        const txClient = createSqlJsClient(dbInstance, true);
        const result = await fn(txClient);
        dbInstance.run('COMMIT');
        persistEmbeddedDb();
        return result;
      } catch (err) {
        try {
          dbInstance.run('ROLLBACK');
        } catch {
          // ignore rollback errors if connection already closed
        }
        throw err;
      }
    },
    getDriver() {
      return 'embedded-sql';
    },
  };
  return client;
}

async function runMysqlMigrations(pool: Pool) {
  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const conn = await pool.getConnection();
  try {
    // Ledger so non-idempotent migrations (ALTER TABLE) run exactly once.
    await conn.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         filename VARCHAR(255) PRIMARY KEY,
         applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
       )`
    );
    const [appliedRows] = await conn.query<RowDataPacket[]>(
      'SELECT filename FROM schema_migrations'
    );
    const applied = new Set(appliedRows.map((row) => String(row.filename)));

    for (const file of files) {
      if (applied.has(file)) continue;
      const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      // Strip comment lines first: a leading comment used to make the whole
      // first statement look like a comment and get skipped.
      const withoutComments = content
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n');
      const statements = withoutComments
        .split(/;\s*\n/)
        .map((s) => s.trim())
        .filter((s) => s && !/^CREATE DATABASE/i.test(s) && !/^USE /i.test(s));
      for (const stmt of statements) {
        await conn.query(stmt);
      }
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
    }
  } finally {
    conn.release();
  }
}

/** sql.js databases created before a schema change keep their old tables. */
function runEmbeddedColumnMigrations(dbInstance: SqlJsDatabase) {
  const requiredColumns: Array<{ table: string; column: string; definition: string }> = [
    { table: 'game_prices', column: 'match_confidence', definition: 'REAL NOT NULL DEFAULT 1' },
    { table: 'game_prices', column: 'match_method', definition: "TEXT NOT NULL DEFAULT 'legacy'" },
    { table: 'game_prices', column: 'status', definition: "TEXT NOT NULL DEFAULT 'available'" },
    { table: 'game_prices', column: 'provider_game_ref', definition: 'TEXT NULL' },
  ];

  for (const { table, column, definition } of requiredColumns) {
    const result = dbInstance.exec(`PRAGMA table_info(${table})`);
    const existing = result[0]?.values?.map((row: unknown[]) => String(row[1])) ?? [];
    if (!existing.includes(column)) {
      dbInstance.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

export async function initDatabase(options?: { memoryOnly?: boolean }): Promise<DbClient> {
  if (initialized && !options?.memoryOnly) {
    return getDb();
  }

  if (!options?.memoryOnly && env.DATABASE_HOST && env.DATABASE_USER) {
    try {
      mysqlPool = mysql.createPool({
        host: env.DATABASE_HOST,
        port: env.DATABASE_PORT,
        user: env.DATABASE_USER,
        password: env.DATABASE_PASSWORD,
        database: env.DATABASE_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        namedPlaceholders: false,
        connectTimeout: 10000,
        // MySQL 8 defaults to caching_sha2_password. Over plain TCP this needs
        // either TLS or explicit public-key retrieval; both are opt-in.
        allowPublicKeyRetrieval: env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL,
        ...(env.DATABASE_SSL
          ? { ssl: { rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED } }
          : {}),
      });
      await mysqlPool.query('SELECT 1');
      await runMysqlMigrations(mysqlPool);
      activeDriver = 'mysql';
      initialized = true;
      console.log(`[GameVault DB] Connected to MySQL 8 at ${env.DATABASE_HOST}:${env.DATABASE_PORT}/${env.DATABASE_NAME}`);
      return createMysqlClient(mysqlPool);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (mysqlPool) {
        await mysqlPool.end().catch(() => {});
        mysqlPool = null;
      }
      if (env.DATABASE_REQUIRED) {
        throw new Error(
          `[GameVault DB] MySQL is required (DATABASE_REQUIRED=true) but the connection failed: ${message}`
        );
      }
      console.warn(
        '[GameVault DB] MySQL 8 connection failed, falling back to embedded SQL persistence:',
        message
      );
    }
  }

  const require = createRequire(import.meta.url);
  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
  const SQL = await initSqlJs({
    locateFile: () => wasmPath,
  });

  if (options?.memoryOnly) {
    sqlJsFilePath = null;
    sqlJsDb = new SQL.Database();
  } else {
    sqlJsFilePath = EMBEDDED_DB_PATH;
    if (fs.existsSync(sqlJsFilePath)) {
      const fileBuf = fs.readFileSync(sqlJsFilePath);
      sqlJsDb = new SQL.Database(fileBuf);
    } else {
      sqlJsDb = new SQL.Database();
    }
  }

  sqlJsDb.run(EMBEDDED_SCHEMA_SQL);
  runEmbeddedColumnMigrations(sqlJsDb);
  if (!options?.memoryOnly) {
    persistEmbeddedDb();
  }
  activeDriver = 'embedded-sql';
  initialized = true;
  if (!options?.memoryOnly) {
    console.log('[GameVault DB] Initialized embedded SQL persistence (.data/gamevault.sqlite). Set DATABASE_HOST to use MySQL 8.');
  }
  return createSqlJsClient(sqlJsDb);
}

export function getDb(): DbClient {
  if (activeDriver === 'mysql' && mysqlPool) {
    return createMysqlClient(mysqlPool);
  }
  if (sqlJsDb) {
    return createSqlJsClient(sqlJsDb);
  }
  throw new Error('Database not initialized. Call initDatabase() first.');
}

export async function closeDatabase(): Promise<void> {
  if (mysqlPool) {
    await mysqlPool.end();
    mysqlPool = null;
  }
  if (sqlJsDb) {
    persistEmbeddedDb();
    sqlJsDb.close();
    sqlJsDb = null;
  }
  initialized = false;
}
