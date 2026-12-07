import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, getDb, initDatabase } from '../../src/config/database.js';
import { GameRepository } from '../../src/repositories/game.repository.js';
import { LibraryService } from '../../src/services/library/library.service.js';
import { normalizeTitle } from '../../src/utils/title-normalizer.js';

describe('Epic import preview against the full catalog', () => {
  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('finds exact matches beyond the first catalog page', async () => {
    const gameRepo = new GameRepository();
    const db = getDb();

    await db.withTransaction(async (tx) => {
      for (let i = 0; i < 600; i++) {
        const title = `Catalog Game ${String(i).padStart(4, '0')}`;
        const norm = normalizeTitle(title);
        await gameRepo.create(
          { title, normalizedTitle: norm.baseNormalized, editionTag: norm.editionTag },
          tx
        );
      }
    });

    const library = new LibraryService();
    const csv = Buffer.from('title\nCatalog Game 0550');
    const preview = await library.previewEpicImport(
      '00000000-0000-4000-8000-000000000000',
      csv,
      'epic.csv'
    );

    expect(preview.items).toHaveLength(1);
    expect(preview.items[0].matchStatus).toBe('matched_exact');
    expect(preview.items[0].matchedTitle).toBe('Catalog Game 0550');
  });
});
