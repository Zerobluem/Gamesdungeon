import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDatabase, initDatabase } from '../../src/config/database.js';
import { env } from '../../src/config/env.js';

describe('GameVault REST API Integration', () => {
  const app = createApp();
  let userAToken = '';
  let userBToken = '';
  let cyberpunkGameId = '';

  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('registers, logs in, and rejects unauthorized access', async () => {
    const unauth = await request(app).get('/api/library');
    expect(unauth.status).toBe(401);

    const regA = await request(app)
      .post('/api/auth/register')
      .set('X-Session-Mode', 'bearer')
      .send({
        username: 'alice_gamer',
        email: 'alice@example.com',
        password: 'Password123!',
      });
    expect(regA.status).toBe(201);
    expect(regA.body.success).toBe(true);
    expect(regA.body.data.token).toBeTruthy();

    const loginA = await request(app)
      .post('/api/auth/login')
      .set('X-Session-Mode', 'bearer')
      .send({
        email: 'alice@example.com',
        password: 'Password123!',
      });
    expect(loginA.status).toBe(200);
    userAToken = loginA.body.data.token;

    const regB = await request(app)
      .post('/api/auth/register')
      .set('X-Session-Mode', 'bearer')
      .send({
        username: 'bob_gamer',
        email: 'bob@example.com',
        password: 'Password123!',
      });
    expect(regB.status).toBe(201);
    userBToken = regB.body.data.token;
  });

  it('imports normalized Steam & Epic games, detects cross-platform duplicates, and enforces user isolation', async () => {
    // Import Steam game via normalized batch endpoint
    const steamImport = await request(app)
      .post('/api/library/import')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        platform: 'steam',
        items: [
          {
            externalId: '1091500',
            title: 'Cyberpunk 2077',
            platform: 'steam',
            playtimeMinutes: 600,
            ownershipType: 'purchased',
          },
          {
            externalId: '1245620',
            title: 'ELDEN RING',
            platform: 'steam',
            playtimeMinutes: 0,
            ownershipType: 'purchased',
          },
        ],
      });
    expect(steamImport.status).toBe(201);
    expect(steamImport.body.data.imported).toBe(2);

    // Import Epic copy of Cyberpunk 2077 via CSV preview + confirm
    const csv = `title,ownership_type\nCyberpunk 2077,purchased\nAlan Wake 2,free_giveaway`;
    const previewRes = await request(app)
      .post('/api/library/import/epic/preview')
      .set('Authorization', `Bearer ${userAToken}`)
      .attach('file', Buffer.from(csv), 'epic.csv');
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.totalParsed).toBe(2);
    expect(previewRes.body.data.items[0].matchStatus).toBe('matched_exact');

    const confirmRes = await request(app)
      .post('/api/library/import/epic')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ items: previewRes.body.data.items });
    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.data.imported).toBe(2);

    // Unified library shows 3 unique games
    const libA = await request(app)
      .get('/api/library')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(libA.status).toBe(200);
    expect(libA.body.data.total).toBe(3);
    const cp = libA.body.data.items.find((g: { title: string }) => g.title === 'Cyberpunk 2077');
    expect(cp.isDuplicate).toBe(true);
    expect(cp.copies).toHaveLength(2);
    cyberpunkGameId = cp.gameId;

    // Duplicate endpoint reports Cyberpunk 2077
    const dupRes = await request(app)
      .get('/api/library/duplicates')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.totalDuplicatedGames).toBe(1);

    // User B cannot see User A's library
    const libB = await request(app)
      .get('/api/library')
      .set('Authorization', `Bearer ${userBToken}`);
    expect(libB.status).toBe(200);
    expect(libB.body.data.total).toBe(0);
  });

  it('calculates real analytics from persisted records and handles wishlist CRUD', async () => {
    const overview = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.totalUniqueGames).toBe(3);
    expect(overview.body.data.duplicateGamesCount).toBe(1);
    expect(overview.body.data.totalPlaytimeMinutes).toBe(600);

    const wishAdd = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ gameId: cyberpunkGameId, targetPrice: 25, currency: 'USD' });
    expect(wishAdd.status).toBe(201);

    const wishList = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(wishList.status).toBe(200);
    expect(wishList.body.data.items).toHaveLength(1);

    const wishDel = await request(app)
      .delete(`/api/wishlist/${cyberpunkGameId}`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(wishDel.status).toBe(200);
  });

  it('validates Steam OpenID state and callback error handling', async () => {
    const initRes = await request(app)
      .get('/api/auth/steam')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(initRes.status).toBe(200);
    expect(initRes.body.data.url).toContain('https://steamcommunity.com/openid/login');

    const badCallback = await request(app).get('/api/auth/steam/callback?state=invalid');
    expect(badCallback.status).toBe(400);
    // The popup bridge must target the configured frontend origin, never '*'.
    expect(badCallback.text).toContain(env.FRONTEND_URL);
    expect(badCallback.text).not.toContain("'*'");
  });

  it('enforces unique accounts and rejects malformed tokens', async () => {
    const duplicateEmail = await request(app).post('/api/auth/register').send({
      username: 'different_name',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(duplicateEmail.status).toBe(409);

    const duplicateUsername = await request(app).post('/api/auth/register').send({
      username: 'alice_gamer',
      email: 'different@example.com',
      password: 'Password123!',
    });
    expect(duplicateUsername.status).toBe(409);

    const malformed = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    expect(malformed.status).toBe(401);
  });

  it('rejects tokens belonging to deleted accounts', async () => {
    const registered = await request(app)
      .post('/api/auth/register')
      .set('X-Session-Mode', 'bearer')
      .send({
        username: 'temp_user',
        email: 'temp@example.com',
        password: 'Password123!',
      });
    expect(registered.status).toBe(201);
    const token = registered.body.data.token;

    const beforeDelete = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(beforeDelete.status).toBe(200);

    const deleted = await request(app)
      .delete('/api/users/me')
      .set('Authorization', `Bearer ${token}`);
    expect(deleted.status).toBe(200);

    const afterDelete = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterDelete.status).toBe(401);
  });

  it('only sends CORS headers to configured origins', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:4200');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:4200');

    const denied = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('validates generic import payloads and restricts metadata edits to owners', async () => {
    const invalidImport = await request(app)
      .post('/api/library/import')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ platform: 'steam', items: [{ externalId: 'x', title: '' }] });
    expect(invalidImport.status).toBe(400);
    expect(invalidImport.body.error.code).toBe('VALIDATION_ERROR');

    const foreignEdit = await request(app)
      .put(`/api/games/${cyberpunkGameId}`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ description: 'edited by another user' });
    expect(foreignEdit.status).toBe(403);

    const ownerEdit = await request(app)
      .put(`/api/games/${cyberpunkGameId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ description: 'edited by owner' });
    expect(ownerEdit.status).toBe(200);
    expect(ownerEdit.body.data.game.description).toBe('edited by owner');
  });

  it('adds wishlist entries by title without inventing platform ownership', async () => {
    const added = await request(app)
      .post('/api/wishlist')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ title: 'Hollow Knight', targetPrice: 10, currency: 'USD' });
    expect(added.status).toBe(201);

    const list = await request(app)
      .get('/api/wishlist')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(
      list.body.data.items.some((item: { title: string }) => item.title === 'Hollow Knight')
    ).toBe(true);
  });

  it('filters, sorts and paginates the unified library in SQL', async () => {
    const auth = { Authorization: `Bearer ${userAToken}` };

    const cyber = await request(app).get('/api/library?search=cyber').set(auth);
    expect(cyber.body.data.total).toBe(1);
    expect(cyber.body.data.items[0].title).toBe('Cyberpunk 2077');

    const epicOnly = await request(app).get('/api/library?platform=epic').set(auth);
    expect(epicOnly.body.data.total).toBe(2);

    const played = await request(app).get('/api/library?playedStatus=played').set(auth);
    expect(played.body.data.total).toBe(1);
    expect(played.body.data.items[0].title).toBe('Cyberpunk 2077');

    const unplayed = await request(app).get('/api/library?playedStatus=unplayed').set(auth);
    expect(unplayed.body.data.total).toBe(2);

    const giveaways = await request(app)
      .get('/api/library?ownershipType=free_giveaway')
      .set(auth);
    expect(giveaways.body.data.total).toBe(1);
    expect(giveaways.body.data.items[0].title).toBe('Alan Wake 2');

    const firstPage = await request(app).get('/api/library?page=1&pageSize=2').set(auth);
    expect(firstPage.body.data.total).toBe(3);
    expect(firstPage.body.data.items).toHaveLength(2);
    expect(firstPage.body.data.pageSize).toBe(2);

    const secondPage = await request(app).get('/api/library?page=2&pageSize=2').set(auth);
    expect(secondPage.body.data.items).toHaveLength(1);

    const byPlaytime = await request(app)
      .get('/api/library?sortBy=playtime&sortDir=desc')
      .set(auth);
    expect(byPlaytime.body.data.items[0].title).toBe('Cyberpunk 2077');
    // Games with unknown playtime sort last.
    expect(byPlaytime.body.data.items[2].title).toBe('Alan Wake 2');
  });

  it('exposes achievements overview and changes passwords safely', async () => {
    const unauthorized = await request(app).get('/api/achievements');
    expect(unauthorized.status).toBe(401);

    const emptyOverview = await request(app)
      .get('/api/achievements')
      .set('Authorization', `Bearer ${userBToken}`);
    expect(emptyOverview.status).toBe(200);
    expect(emptyOverview.body.data.summary.totalAchievements).toBe(0);

    const wrongPassword = await request(app)
      .put('/api/users/me/password')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ currentPassword: 'WrongPassword1!', newPassword: 'NewPassword123!' });
    expect(wrongPassword.status).toBe(401);

    const tooShort = await request(app)
      .put('/api/users/me/password')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ currentPassword: 'Password123!', newPassword: 'short' });
    expect(tooShort.status).toBe(400);

    const changed = await request(app)
      .put('/api/users/me/password')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
    expect(changed.status).toBe(200);

    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'Password123!' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post('/api/auth/login')
      .set('X-Session-Mode', 'bearer')
      .send({ email: 'alice@example.com', password: 'NewPassword123!' });
    expect(newLogin.status).toBe(200);
    userAToken = newLogin.body.data.token;
  });
});
