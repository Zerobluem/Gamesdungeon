export class RequestThrottler {
  private lastRunAt = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly minIntervalMs: number) {}

  schedule<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      const now = Date.now();
      const wait = Math.max(0, this.lastRunAt + this.minIntervalMs - now);
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      this.lastRunAt = Date.now();
      return fn();
    });
    this.queue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }
}

/**
 * Sliding-window limiter for providers with a documented request quota
 * (e.g. IsThereAnyDeal: 1000 requests per 5 minutes). Unlike RequestThrottler
 * it allows bursts up to the quota while never exceeding the window.
 */
export class SlidingWindowRateLimiter {
  private timestamps: number[] = [];
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms))
  ) {}

  schedule<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      for (;;) {
        const now = this.now();
        this.timestamps = this.timestamps.filter((stamp) => now - stamp < this.windowMs);
        if (this.timestamps.length < this.maxRequests) {
          this.timestamps.push(now);
          break;
        }
        const waitMs = this.windowMs - (now - this.timestamps[0]) + 1;
        await this.sleep(waitMs);
      }
      return fn();
    });
    this.queue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }
}
