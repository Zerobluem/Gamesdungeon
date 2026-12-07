import { PricingEngineService } from './pricing-engine.service.js';

/**
 * Processes the price enrichment queue in small batches on a timer.
 * In-process by design: the queue lives in the database, so restarts resume
 * where they left off, and a single worker avoids duplicate provider calls.
 */
export class PriceEnrichmentWorker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly engine = new PricingEngineService(),
    private readonly intervalMs = 15000,
    private readonly batchSize = 3
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const summary = await this.engine.processQueueBatch(this.batchSize);
      if (summary.processed > 0) {
        console.log(
          `[GameVault Pricing] processed=${summary.processed} priced=${summary.priced} review=${summary.needsReview} failed=${summary.failed}`
        );
      }
    } catch (err) {
      console.error('[GameVault Pricing] Worker tick failed.', err);
    } finally {
      this.running = false;
    }
  }
}
