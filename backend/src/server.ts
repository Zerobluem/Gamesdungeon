import { closeDatabase, initDatabase } from './config/database.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { PriceEnrichmentWorker } from './services/pricing/engine/price-enrichment.worker.js';

async function bootstrap() {
  await initDatabase();
  const app = createApp();
  const worker = new PriceEnrichmentWorker();
  worker.start();

  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[GameVault] Server listening on http://0.0.0.0:${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[GameVault] ${signal} received, shutting down.`);
    worker.stop();
    server.close(() => {
      void closeDatabase().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[GameVault] Fatal startup error:', err);
  process.exit(1);
});
