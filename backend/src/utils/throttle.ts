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
