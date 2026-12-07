import { describe, expect, it } from 'vitest';
import { SlidingWindowRateLimiter } from '../../src/utils/throttle.js';

describe('SlidingWindowRateLimiter', () => {
  it('allows a burst up to the quota, then waits for the window to free up', async () => {
    let now = 0;
    const sleeps: number[] = [];
    const limiter = new SlidingWindowRateLimiter(
      3,
      1000,
      () => now,
      async (ms) => {
        sleeps.push(ms);
        now += ms;
      }
    );

    const callTimes: number[] = [];
    for (let i = 0; i < 5; i++) {
      await limiter.schedule(async () => {
        callTimes.push(now);
      });
    }

    expect(callTimes).toEqual([0, 0, 0, 1001, 1001]);
    expect(sleeps).toEqual([1001]);
  });

  it('never exceeds the quota inside any window', async () => {
    let now = 0;
    const limiter = new SlidingWindowRateLimiter(2, 100, () => now, async (ms) => {
      now += ms;
    });

    const callTimes: number[] = [];
    for (let i = 0; i < 6; i++) {
      await limiter.schedule(async () => {
        callTimes.push(now);
      });
    }

    for (const time of callTimes) {
      const inWindow = callTimes.filter((t) => t >= time && t < time + 100);
      expect(inWindow.length).toBeLessThanOrEqual(2);
    }
  });

  it('serializes concurrent callers', async () => {
    let now = 0;
    const limiter = new SlidingWindowRateLimiter(10, 1000, () => now, async (ms) => {
      now += ms;
    });
    let active = 0;
    let maxActive = 0;

    await Promise.all(
      Array.from({ length: 10 }, () =>
        limiter.schedule(async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await Promise.resolve();
          active--;
        })
      )
    );

    expect(maxActive).toBe(1);
  });
});
