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

  it('parses Epic order-history exports and deduplicates offers', () => {
    const json = JSON.stringify({
      schemaVersion: 2,
      orders: [
        {
          orderId: 'order-1',
          date: '2020-05-14T16:00:00.000Z',
          isFree: true,
          items: [
            { name: 'Grand Theft Auto V', offerId: 'offer-a', isFree: true },
            { name: 'Hades', offerId: 'offer-b', isFree: true },
          ],
        },
        {
          orderId: 'order-2',
          date: '2021-01-02T10:00:00.000Z',
          isFree: false,
          items: [{ name: 'Hades', offerId: 'offer-b', price: 9.99 }],
        },
      ],
    });

    const parsed = parseEpicFile(Buffer.from(json), 'My_Epic_Games_Library.json');
    expect(parsed).toHaveLength(2);

    const hades = parsed.find((entry) => entry.title === 'Hades')!;
    expect(hades.ownershipType).toBe('free_giveaway');
    expect(hades.acquiredAt).toBe('2020-05-14');
    expect(hades.playtimeMinutes).toBeNull();
    expect(hades.externalId).toBe('offer-b');
  });

  it('parses BOM-prefixed CSV exports with a gameName column', () => {
    const csv = '\uFEFFgameName\nHades\nControl\n';
    const parsed = parseEpicFile(Buffer.from(csv), 'epic.csv');
    expect(parsed.map((entry) => entry.title)).toEqual(['Hades', 'Control']);
  });

  it('accepts alternate wrapper keys such as records', () => {
    const json = JSON.stringify({ records: [{ title: 'Hades' }, { name: 'Control' }] });
    const parsed = parseEpicFile(Buffer.from(json), 'library.json');
    expect(parsed.map((entry) => entry.title)).toEqual(['Hades', 'Control']);
  });
});
