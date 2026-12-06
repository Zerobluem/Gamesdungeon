import { describe, expect, it } from 'vitest';
import { normalizeTitle, titleSimilarity } from '../../src/utils/title-normalizer.js';

describe('title-normalizer', () => {
  it('normalizes punctuation and preserves edition tags separately', () => {
    const base = normalizeTitle('The Witcher 3: Wild Hunt');
    const goty = normalizeTitle('The Witcher 3: Wild Hunt - Game of the Year Edition');

    expect(base.baseNormalized).toBe('the witcher 3 wild hunt');
    expect(base.editionTag).toBeNull();

    expect(goty.baseNormalized).toBe('the witcher 3 wild hunt');
    expect(goty.editionTag).toBe('GOTY');
  });

  it('distinguishes year remakes from originals via editionTag', () => {
    const oldRe4 = normalizeTitle('Resident Evil 4 (2005)');
    const newRe4 = normalizeTitle('Resident Evil 4 (2023)');

    expect(oldRe4.baseNormalized).toBe('resident evil 4');
    expect(oldRe4.editionTag).toBe('2005');
    expect(newRe4.editionTag).toBe('2023');
    expect(oldRe4.editionTag).not.toBe(newRe4.editionTag);
  });

  it('computes high similarity for minor variations', () => {
    expect(titleSimilarity('cyberpunk 2077', 'cyberpunk 2077')).toBe(1);
    expect(titleSimilarity('the witcher 3 wild hunt', 'the witcher 3 wild hunts')).toBeGreaterThan(0.78);
    expect(titleSimilarity('hollow knight', 'elden ring')).toBeLessThan(0.4);
  });
});
