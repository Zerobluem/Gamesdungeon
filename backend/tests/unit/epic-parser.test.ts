import { describe, expect, it } from 'vitest';
import { parseEpicFile } from '../../src/services/platforms/epic/epic-parser.util.js';

describe('Epic CSV/JSON Parser', () => {
  it('parses CSV and preserves null playtime when missing', () => {
    const csv = `title,ownership_type,acquired_at
Alan Wake 2,purchased,2024-02-10
Control,free_giveaway,2021-06-10`;

    const parsed = parseEpicFile(Buffer.from(csv), 'epic_export.csv');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].platform).toBe('epic');
    expect(parsed[0].title).toBe('Alan Wake 2');
    expect(parsed[0].playtimeMinutes).toBeNull();
    expect(parsed[1].ownershipType).toBe('free_giveaway');
  });

  it('parses JSON array with optional playtime hours', () => {
    const json = JSON.stringify([
      { title: 'Cyberpunk 2077', ownership_type: 'purchased', playtime_hours: 12.5 },
      { name: 'Rocket League', ownership: 'f2p' },
    ]);

    const parsed = parseEpicFile(Buffer.from(json), 'library.json');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].playtimeMinutes).toBe(750);
    expect(parsed[1].ownershipType).toBe('free_to_play');
    expect(parsed[1].playtimeMinutes).toBeNull();
  });

  it('rejects empty files', () => {
    expect(() => parseEpicFile(Buffer.from('   '), 'empty.csv')).toThrow();
  });
});
