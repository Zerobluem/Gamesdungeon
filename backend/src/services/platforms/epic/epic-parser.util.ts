import { parse } from 'csv-parse/sync';
import { GameImport, OwnershipType } from '../../../types/game-import.types.js';
import { AppError } from '../../../utils/app-error.js';

const VALID_OWNERSHIP = new Set<OwnershipType>([
  'purchased',
  'free_giveaway',
  'free_to_play',
  'subscription',
  'manual',
  'unknown',
]);

function normalizeOwnership(raw?: unknown): OwnershipType {
  if (typeof raw !== 'string') return 'purchased';
  const val = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (val === 'giveaway' || val === 'free' || val === 'epic_free') return 'free_giveaway';
  if (val === 'f2p' || val === 'free_to_play') return 'free_to_play';
  if (VALID_OWNERSHIP.has(val as OwnershipType)) return val as OwnershipType;
  return 'purchased';
}

function parsePlaytimeMinutes(row: Record<string, unknown>): number | null {
  const minVal = row.playtime_minutes ?? row.playtimeMinutes ?? row.minutes;
  if (minVal !== undefined && minVal !== null && minVal !== '') {
    const parsed = Number(minVal);
    if (!Number.isNaN(parsed) && parsed >= 0) return Math.round(parsed);
  }
  const hrsVal = row.playtime_hours ?? row.playtimeHours ?? row.hours;
  if (hrsVal !== undefined && hrsVal !== null && hrsVal !== '') {
    const parsed = Number(hrsVal);
    if (!Number.isNaN(parsed) && parsed >= 0) return Math.round(parsed * 60);
  }
  return null;
}

function extractEntryFromObject(obj: Record<string, unknown>, index: number): GameImport | null {
  const rawTitle =
    obj.title ?? obj.Title ?? obj.name ?? obj.Name ?? obj.game ?? obj.Game ?? obj.appTitle;
  if (typeof rawTitle !== 'string' || !rawTitle.trim()) return null;

  const title = rawTitle.trim().slice(0, 255);
  const rawExtId =
    obj.externalId ?? obj.external_id ?? obj.appName ?? obj.app_name ?? obj.catalogItemId ?? obj.id;
  const externalId =
    typeof rawExtId === 'string' || typeof rawExtId === 'number'
      ? String(rawExtId).trim()
      : `epic_import_${index}_${title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24)}`;

  const acquiredRaw = obj.acquiredAt ?? obj.acquired_at ?? obj.purchaseDate ?? obj.date;
  const acquiredAt =
    typeof acquiredRaw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(acquiredRaw.trim())
      ? acquiredRaw.trim().slice(0, 10)
      : null;

  return {
    externalId,
    title,
    platform: 'epic',
    playtimeMinutes: parsePlaytimeMinutes(obj),
    ownershipType: normalizeOwnership(obj.ownershipType ?? obj.ownership_type ?? obj.ownership),
    installationStatus: 'unknown',
    acquiredAt,
    metadata: {
      importedFrom: 'epic_file',
    },
  };
}

export function parseEpicFile(buffer: Buffer, filename: string): GameImport[] {
  const text = buffer.toString('utf8').trim();
  if (!text) {
    throw new AppError(400, 'EMPTY_IMPORT_FILE', 'The uploaded Epic library file is empty.');
  }

  const lowerName = filename.toLowerCase();
  const looksLikeJson = lowerName.endsWith('.json') || text.startsWith('[') || text.startsWith('{');

  if (looksLikeJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new AppError(400, 'INVALID_JSON', 'Could not parse the uploaded JSON file.');
    }

    let list: unknown[] = [];
    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const candidate = obj.games ?? obj.library ?? obj.items ?? obj.data;
      if (Array.isArray(candidate)) {
        list = candidate;
      }
    }

    if (list.length === 0) {
      throw new AppError(
        400,
        'NO_GAMES_FOUND',
        'No game entries found in JSON. Expected an array or { games: [...] }.'
      );
    }

    const normalized = list
      .map((item, idx) =>
        typeof item === 'string'
          ? extractEntryFromObject({ title: item }, idx)
          : item && typeof item === 'object'
            ? extractEntryFromObject(item as Record<string, unknown>, idx)
            : null
      )
      .filter((x): x is GameImport => x !== null);

    if (normalized.length === 0) {
      throw new AppError(400, 'NO_VALID_GAMES', 'No valid game titles were found in the JSON file.');
    }
    return normalized;
  }

  // CSV parsing
  let records: Array<Record<string, unknown>>;
  try {
    records = parse(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    }) as Array<Record<string, unknown>>;
  } catch {
    throw new AppError(400, 'INVALID_CSV', 'Could not parse the uploaded CSV file.');
  }

  const normalized = records
    .map((row, idx) => extractEntryFromObject(row, idx))
    .filter((x): x is GameImport => x !== null);

  if (normalized.length === 0) {
    throw new AppError(
      400,
      'NO_VALID_GAMES',
      'No valid game titles found in CSV. Include a "title" or "name" column.'
    );
  }
  return normalized;
}
