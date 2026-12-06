import { GameImport, PlatformAdapter } from '../../../types/game-import.types.js';
import { parseEpicFile } from './epic-parser.util.js';

export class EpicService implements PlatformAdapter {
  readonly platformSlug = 'epic' as const;

  normalizeEntry(raw: unknown): GameImport {
    const item = raw as Partial<GameImport> & { title: string };
    return {
      externalId:
        item.externalId ||
        `epic_manual_${item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32)}`,
      title: item.title.trim(),
      platform: 'epic',
      playtimeMinutes: item.playtimeMinutes ?? null,
      ownershipType: item.ownershipType ?? 'purchased',
      installationStatus: item.installationStatus ?? 'unknown',
      acquiredAt: item.acquiredAt ?? null,
      coverImage: item.coverImage ?? null,
      metadata: item.metadata ?? {},
    };
  }

  parseImportFile(buffer: Buffer, filename: string): GameImport[] {
    return parseEpicFile(buffer, filename);
  }
}
