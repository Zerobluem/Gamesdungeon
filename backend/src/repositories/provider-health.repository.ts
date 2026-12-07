import { DbClient, getDb } from '../config/database.js';
import { ProviderHealthRow } from '../models/price.model.js';

export class ProviderHealthRepository {
  async record(
    provider: string,
    outcome: 'success' | 'failure',
    error: string | null = null,
    db: DbClient = getDb()
  ): Promise<void> {
    const existing = await db.queryOne<ProviderHealthRow>(
      'SELECT * FROM pricing_provider_health WHERE provider = ? LIMIT 1',
      [provider]
    );

    if (!existing) {
      await db.execute(
        `INSERT INTO pricing_provider_health
         (provider, last_success_at, last_failure_at, last_error, consecutive_failures, total_successes, total_failures)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          provider,
          outcome === 'success' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
          outcome === 'failure' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
          outcome === 'failure' ? error : null,
          outcome === 'failure' ? 1 : 0,
          outcome === 'success' ? 1 : 0,
          outcome === 'failure' ? 1 : 0,
        ]
      );
      return;
    }

    if (outcome === 'success') {
      await db.execute(
        `UPDATE pricing_provider_health
         SET last_success_at = CURRENT_TIMESTAMP, last_error = NULL, consecutive_failures = 0,
             total_successes = total_successes + 1
         WHERE provider = ?`,
        [provider]
      );
    } else {
      await db.execute(
        `UPDATE pricing_provider_health
         SET last_failure_at = CURRENT_TIMESTAMP, last_error = ?,
             consecutive_failures = consecutive_failures + 1,
             total_failures = total_failures + 1
         WHERE provider = ?`,
        [error, provider]
      );
    }
  }

  async listAll(db: DbClient = getDb()): Promise<ProviderHealthRow[]> {
    return db.query<ProviderHealthRow>(
      'SELECT * FROM pricing_provider_health ORDER BY provider ASC'
    );
  }
}
