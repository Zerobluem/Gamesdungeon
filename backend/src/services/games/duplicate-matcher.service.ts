import { UserLibraryJoinedRow } from '../../repositories/library.repository.js';
import { titleSimilarity } from '../../utils/title-normalizer.js';

export interface ExactDuplicateEntry {
  gameId: string;
  title: string;
  coverImage: string | null;
  editionTag: string | null;
  platforms: Array<{
    platformId: number;
    platformName: string;
    platformSlug: 'steam' | 'epic';
    ownershipType: string;
    playtimeMinutes: number | null;
  }>;
  totalPlaytimeMinutes: number;
}

export interface FuzzyDuplicateSuggestion {
  sourceGameId: string;
  sourceTitle: string;
  sourceEditionTag: string | null;
  sourcePlatforms: string[];
  targetGameId: string;
  targetTitle: string;
  targetEditionTag: string | null;
  targetPlatforms: string[];
  similarityScore: number;
  editionMismatchWarning: boolean;
}

export class DuplicateMatcherService {
  detectDuplicates(
    rows: UserLibraryJoinedRow[],
    dismissedPairs: Array<{ source_game_id: string; target_game_id: string }>
  ): {
    exactDuplicates: ExactDuplicateEntry[];
    fuzzySuggestions: FuzzyDuplicateSuggestion[];
  } {
    const grouped = new Map<string, UserLibraryJoinedRow[]>();
    for (const row of rows) {
      const list = grouped.get(row.game_id) ?? [];
      list.push(row);
      grouped.set(row.game_id, list);
    }

    const exactDuplicates: ExactDuplicateEntry[] = [];
    const singlePlatformGames: Array<{
      gameId: string;
      title: string;
      normalizedTitle: string;
      editionTag: string | null;
      platforms: string[];
    }> = [];

    for (const [gameId, copies] of grouped.entries()) {
      const distinctPlatforms = new Set(copies.map((c) => c.platform_id));
      if (distinctPlatforms.size > 1) {
        exactDuplicates.push({
          gameId,
          title: copies[0].title,
          coverImage: copies[0].cover_image,
          editionTag: copies[0].edition_tag,
          platforms: copies.map((c) => ({
            platformId: c.platform_id,
            platformName: c.platform_name,
            platformSlug: c.platform_slug,
            ownershipType: c.ownership_type,
            playtimeMinutes: c.playtime_minutes,
          })),
          totalPlaytimeMinutes: copies.reduce((sum, c) => sum + (c.playtime_minutes ?? 0), 0),
        });
      } else {
        singlePlatformGames.push({
          gameId,
          title: copies[0].title,
          normalizedTitle: copies[0].normalized_title,
          editionTag: copies[0].edition_tag,
          platforms: copies.map((c) => c.platform_slug),
        });
      }
    }

    const dismissedSet = new Set<string>();
    for (const d of dismissedPairs) {
      dismissedSet.add(`${d.source_game_id}:${d.target_game_id}`);
      dismissedSet.add(`${d.target_game_id}:${d.source_game_id}`);
    }

    const fuzzySuggestions: FuzzyDuplicateSuggestion[] = [];
    for (let i = 0; i < singlePlatformGames.length; i++) {
      for (let j = i + 1; j < singlePlatformGames.length; j++) {
        const a = singlePlatformGames[i];
        const b = singlePlatformGames[j];
        // Only suggest across distinct platforms or when editions differ
        const samePlatformOnly =
          a.platforms.length === 1 && b.platforms.length === 1 && a.platforms[0] === b.platforms[0];
        if (samePlatformOnly) continue;
        if (dismissedSet.has(`${a.gameId}:${b.gameId}`)) continue;

        const score = titleSimilarity(a.normalizedTitle, b.normalizedTitle);
        if (score >= 0.78) {
          const editionMismatch =
            (a.editionTag || '') !== (b.editionTag || '') ||
            /\b(dlc|soundtrack)\b/i.test(a.editionTag || '') ||
            /\b(dlc|soundtrack)\b/i.test(b.editionTag || '');

          fuzzySuggestions.push({
            sourceGameId: a.gameId,
            sourceTitle: a.title,
            sourceEditionTag: a.editionTag,
            sourcePlatforms: a.platforms,
            targetGameId: b.gameId,
            targetTitle: b.title,
            targetEditionTag: b.editionTag,
            targetPlatforms: b.platforms,
            similarityScore: score,
            editionMismatchWarning: editionMismatch,
          });
        }
      }
    }

    fuzzySuggestions.sort((x, y) => y.similarityScore - x.similarityScore);
    return { exactDuplicates, fuzzySuggestions };
  }
}
