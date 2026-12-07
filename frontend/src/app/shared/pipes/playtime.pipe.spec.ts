import { describe, expect, it } from 'vitest';
import { PlaytimePipe } from './playtime.pipe';

describe('PlaytimePipe', () => {
  const pipe = new PlaytimePipe();

  it('distinguishes unknown, zero and sub-hour playtime', () => {
    expect(pipe.transform(null)).toBe('Unrecorded');
    expect(pipe.transform(undefined)).toBe('Unrecorded');
    expect(pipe.transform(0)).toBe('0 hrs (Unplayed)');
    expect(pipe.transform(45)).toBe('45 min');
  });

  it('formats hours with less precision for large values', () => {
    expect(pipe.transform(90)).toBe('1.5 hrs');
    expect(pipe.transform(6000)).toBe('100 hrs');
  });
});
