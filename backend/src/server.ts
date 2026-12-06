import { initDatabase } from './config/database.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

async function bootstrap() {
  await initDatabase();
  const app = createApp();
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[GameVault] Server listening on http://0.0.0.0:${env.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[GameVault] Fatal startup error:', err);
  process.exit(1);
});
