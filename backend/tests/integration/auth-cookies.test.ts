import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { closeDatabase, getDb, initDatabase } from '../../src/config/database.js';
import { env } from '../../src/config/env.js';

interface CookieCarrier {
  headers: Record<string, unknown>;
}

function setCookies(res: CookieCarrier): string[] {
  return (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

function rawCookie(res: CookieCarrier, name: string): string {
  return setCookies(res).find((cookie) => cookie.startsWith(`${name}=`)) ?? '';
}

function cookieValue(res: CookieCarrier, name: string): string | null {
  const raw = rawCookie(res, name);
  if (!raw) return null;
  return raw.split(';')[0].slice(name.length + 1);
}

describe('Cookie session authentication', () => {
  const app = createApp();

  let userId = '';
  let userEmail = '';
  let username = '';

  beforeAll(async () => {
    await initDatabase({ memoryOnly: true });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('issues an HttpOnly session cookie and a readable CSRF cookie', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({
      username: 'cookie_user',
      email: 'cookie@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    // Browsers never receive the JWT in the body.
    expect(res.body.data.token).toBeUndefined();

    const session = rawCookie(res, 'gv_session');
    const csrf = rawCookie(res, 'gv_csrf');
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(csrf).not.toMatch(/HttpOnly/i);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    userId = me.body.data.user.id;
    userEmail = me.body.data.user.email;
    username = me.body.data.user.username;
  });

  it('requires a matching CSRF header for cookie-authenticated mutations', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({
      email: 'cookie@example.com',
      password: 'Password123!',
    });
    const csrf = cookieValue(login, 'gv_csrf')!;

    const missing = await agent.post('/api/wishlist').send({ title: 'No CSRF' });
    expect(missing.status).toBe(403);
    expect(missing.body.error.code).toBe('CSRF_TOKEN_INVALID');

    const mismatched = await agent
      .post('/api/wishlist')
      .set('X-CSRF-Token', 'definitely-wrong')
      .send({ title: 'Wrong CSRF' });
    expect(mismatched.status).toBe(403);

    const accepted = await agent
      .post('/api/wishlist')
      .set('X-CSRF-Token', csrf)
      .send({ title: 'Cookie Game' });
    expect(accepted.status).toBe(201);
  });

  it('revokes the server-side session on logout, not just the cookie', async () => {
    const agent = request.agent(app);
    const login = await agent.post('/api/auth/login').send({
      email: 'cookie@example.com',
      password: 'Password123!',
    });
    const csrf = cookieValue(login, 'gv_csrf')!;
    const session = cookieValue(login, 'gv_session')!;

    const logout = await agent.post('/api/auth/logout').set('X-CSRF-Token', csrf);
    expect(logout.status).toBe(200);

    // Replaying the captured cookie must fail because the session row is revoked.
    const replay = await request(app).get('/api/auth/me').set('Cookie', `gv_session=${session}`);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REVOKED');
  });

  it('rejects sessions belonging to deleted accounts', async () => {
    const agent = request.agent(app);
    const registered = await agent.post('/api/auth/register').send({
      username: 'delete_cookie_user',
      email: 'delete_cookie@example.com',
      password: 'Password123!',
    });
    const csrf = cookieValue(registered, 'gv_csrf')!;
    const session = cookieValue(registered, 'gv_session')!;

    const deleted = await agent.delete('/api/users/me').set('X-CSRF-Token', csrf);
    expect(deleted.status).toBe(200);

    const replay = await request(app).get('/api/auth/me').set('Cookie', `gv_session=${session}`);
    expect(replay.status).toBe(401);
  });

  it('rejects expired server-side sessions even with a valid JWT', async () => {
    const expiredSessionId = 'expired-session-test';
    await getDb().execute(
      'INSERT INTO user_sessions (id, user_id, expires_at) VALUES (?, ?, ?)',
      [expiredSessionId, userId, Date.now() - 60_000]
    );

    const token = jwt.sign(
      { id: userId, email: userEmail, username, sid: expiredSessionId },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app).get('/api/auth/me').set('Cookie', `gv_session=${token}`);
    expect(res.status).toBe(401);
  });

  it('revokes other sessions when the password changes but keeps the current one', async () => {
    const agentA = request.agent(app);
    const loginA = await agentA.post('/api/auth/login').send({
      email: 'cookie@example.com',
      password: 'Password123!',
    });
    const csrfA = cookieValue(loginA, 'gv_csrf')!;

    const agentB = request.agent(app);
    await agentB.post('/api/auth/login').send({
      email: 'cookie@example.com',
      password: 'Password123!',
    });
    expect((await agentB.get('/api/auth/me')).status).toBe(200);

    const changed = await agentA
      .put('/api/users/me/password')
      .set('X-CSRF-Token', csrfA)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
    expect(changed.status).toBe(200);

    expect((await agentA.get('/api/auth/me')).status).toBe(200);
    expect((await agentB.get('/api/auth/me')).status).toBe(401);
  });
});
