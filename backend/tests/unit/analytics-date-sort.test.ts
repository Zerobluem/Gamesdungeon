import { describe, expect, it } from 'vitest';
import { toComparableTimestamp } from '../../src/services/analytics/analytics.service.js';

describe('analytics date sorting', () => {
  it('normalizes MySQL Date objects and string timestamps', () => {
    const date = new Date('2024-01-02T03:04:05.000Z');
    expect(toComparableTimestamp(date)).toBe('2024-01-02T03:04:05.000Z');
    expect(toComparableTimestamp('2024-01-02 03:04:05')).toBe('2024-01-02 03:04:05');
    expect(toComparableTimestamp(null)).toBe('');
    expect(toComparableTimestamp(undefined)).toBe('');
  });

  it('keeps chronological ordering across mixed representations', () => {
    const older = toComparableTimestamp(new Date('2023-05-01T00:00:00.000Z'));
    const newer = toComparableTimestamp('2024-05-01T00:00:00.000Z');
    expect(older.localeCompare(newer)).toBeLessThan(0);
  });
});
