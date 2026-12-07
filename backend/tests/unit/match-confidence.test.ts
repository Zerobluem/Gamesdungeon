import { describe, expect, it } from 'vitest';
import {
  isConfidentMatch,
  scoreTitleMatch,
} from '../../src/services/pricing/engine/match-confidence.js';

describe('pricing match confidence', () => {
  it('scores an exact normalized title with the same edition as confident', () => {
    const match = scoreTitleMatch('Cyberpunk 2077', null, 'Cyberpunk 2077');
    expect(match.score).toBeGreaterThanOrEqual(0.99);
    expect(match.method).toBe('normalized_title');
    expect(isConfidentMatch(match.score, 0.8)).toBe(true);
  });

  it('treats edition mismatches as uncertain instead of auto-accepting', () => {
    const match = scoreTitleMatch('Control', null, 'Control Ultimate Edition');
    expect(match.score).toBeLessThan(0.8);
    expect(isConfidentMatch(match.score, 0.8)).toBe(false);
  });

  it('scores near-identical titles highly and unrelated titles low', () => {
    const similar = scoreTitleMatch('The Witcher 3 Wild Hunt', null, 'The Witcher 3: Wild Hun');
    const unrelated = scoreTitleMatch('Hollow Knight', null, 'Elden Ring');
    expect(similar.score).toBeGreaterThan(unrelated.score);
    expect(unrelated.score).toBeLessThan(0.4);
  });
});
