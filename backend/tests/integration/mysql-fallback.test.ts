import { afterAll, describe, expect, it } from 'vitest';

// Gated: verifies the graceful degradation path when MySQL is unreachable.
const shouldRun = process.env.MYSQL_FALLBACK_VERIFY === '1';

describe.skipIf(!shouldRun)('MySQL connection failure handling', () => {
  afterAll(async () => {
    const { closeDatabase } = await import('../../src/config/database.js');
    await closeDatabase();
  });

  it('falls back to embedded SQL and keeps the API usable when MySQL is unreachable', async () => {
    process.env.DATABASE_HOST = '127.0.0.1';
    process.env.DATABASE_PORT = '3399'; // nothing listens here
    process.env.DATABASE_USER = 'nobody';
    process.env.DATABASE_PASSWORD = 'nobody';
    process.env.DATABASE_NAME = 'gamevault_missing';
    process.env.NODE_ENV = 'test';

    // Dynamic imports so env.ts reads the values above (static imports hoist).
    const { initDatabase, getDb } = await import('../../src/config/database.js');
    await initDatabase();
    expect(getDb().getDriver()).toBe('embedded-sql');

    const { AuthService } = await import('../../src/services/auth/auth.service.js');
    const auth = new AuthService();
    const registered = await auth.register({
      username: 'fallback_user',
      email: 'fallback@example.com',
      password: 'Password123!',
    });
    expect(registered.user.email).toBe('fallback@example.com');

    const loggedIn = await auth.login({
      email: 'fallback@example.com',
      password: 'Password123!',
    });
    expect(loggedIn.token).toBeTruthy();
  });
});
