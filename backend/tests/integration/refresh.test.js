import { describe, test, expect, beforeAll, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import User from '../../src/models/User.js';
import RefreshToken from '../../src/models/RefreshToken.js';
import { hashToken } from '../../src/services/token.service.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import { registerUser, auth, refreshCookie, refreshCookieLine } from '../helpers/factories.js';

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

const asha = { email: 'asha@example.com', password: 'feedindia1' };
const login = () => request(app).post('/api/auth/login').send(asha);
const refresh = (cookie) => {
  const req = request(app).post('/api/auth/refresh');
  return cookie ? req.set('Cookie', cookie) : req;
};
const logout = (cookie) => {
  const req = request(app).post('/api/auth/logout');
  return cookie ? req.set('Cookie', cookie) : req;
};
const me = (token) => request(app).get('/api/auth/me').set(auth(token));

// Register Asha, then log in: returns the login response + her refresh cookie.
async function loggedIn() {
  await registerUser('NGO', asha);
  const res = await login();
  return { res, cookie: refreshCookie(res) };
}

describe('login / register set the refresh cookie', () => {
  test('login: httpOnly, SameSite=Strict, Path=/api/auth, 7 days, and NOT in the JSON body', async () => {
    const { res } = await loggedIn();
    const line = refreshCookieLine(res);

    expect(line).toMatch(/HttpOnly/);
    expect(line).toMatch(/SameSite=Strict/);
    expect(line).toMatch(/Path=\/api\/auth/);
    expect(line).toMatch(new RegExp(`Max-Age=${7 * 24 * 60 * 60}`));
    expect(line).not.toMatch(/Secure/); // tests are not "production", so no HTTPS-only flag
    expect(res.body.token).toEqual(expect.any(String)); // access token: body
    expect(JSON.stringify(res.body)).not.toContain(refreshCookie(res).split('=')[1]); // refresh token: cookie only
  });

  test('register sets the cookie too', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Riya', email: 'riya@example.com', password: 'biryani123', role: 'PROVIDER' });
    expect(res.status).toBe(201);
    expect(refreshCookie(res)).toMatch(/^refreshToken=[0-9a-f]{80}$/);
  });

  test('the DB stores only a SHA-256 hash of the refresh token', async () => {
    const { cookie } = await loggedIn();
    const raw = cookie.split('=')[1];

    expect(await RefreshToken.findOne({ tokenHash: raw })).toBeNull();
    const doc = await RefreshToken.findOne({ tokenHash: hashToken(raw) });
    expect(doc).not.toBeNull();
    expect(doc.revokedAt).toBeNull();
  });

  test('a TTL index lets MongoDB delete expired tokens by itself', async () => {
    await RefreshToken.init(); // make sure indexes are built
    const indexes = await RefreshToken.collection.indexes();
    const ttl = indexes.find((i) => i.key.expiresAt === 1);
    expect(ttl.expireAfterSeconds).toBe(0);
  });
});

describe('POST /api/auth/refresh', () => {
  test('valid cookie -> 200, a NEW access token that works, and a NEW cookie (rotation)', async () => {
    const { cookie } = await loggedIn();

    const res = await refresh(cookie);

    expect(res.status).toBe(200);
    expect((await me(res.body.token)).status).toBe(200);
    expect(refreshCookie(res)).toMatch(/^refreshToken=/);
    expect(refreshCookie(res)).not.toBe(cookie);
  });

  test('no cookie -> 401', async () => {
    expect((await refresh()).status).toBe(401);
  });

  test('made-up cookie -> 401 and the browser is told to delete it', async () => {
    const res = await refresh('refreshToken=i-made-this-up');
    expect(res.status).toBe(401);
    expect(refreshCookieLine(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
  });

  test('expired refresh token -> 401', async () => {
    const { cookie } = await loggedIn();
    await RefreshToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await refresh(cookie)).status).toBe(401);
  });

  test('user deleted after login -> 401', async () => {
    const { cookie } = await loggedIn();
    await User.deleteMany({});
    expect((await refresh(cookie)).status).toBe(401);
  });

  test('a refresh token works only ONCE', async () => {
    const { cookie } = await loggedIn();
    expect((await refresh(cookie)).status).toBe(200);
    expect((await refresh(cookie)).status).toBe(401);
  });

  test('REUSE DETECTION: an old token comes back -> the whole login session is killed', async () => {
    const { cookie: stolen } = await loggedIn(); // a thief copies this cookie
    const realUser = await refresh(stolen); // the real user refreshes first, gets a new cookie
    const newCookie = refreshCookie(realUser);

    expect((await refresh(stolen)).status).toBe(401); // thief replays the old one -> alarm
    expect((await refresh(newCookie)).status).toBe(401); // ...and the new one is dead too

    // every token of that login (family) is now revoked
    const { family } = await RefreshToken.findOne({ tokenHash: hashToken(stolen.split('=')[1]) });
    expect(await RefreshToken.countDocuments({ family, revokedAt: null })).toBe(0);
  });

  test('reuse detection kills only THAT login, not the same user on another device', async () => {
    const { cookie: laptop } = await loggedIn();
    const phone = refreshCookie(await login()); // second login = second family

    await refresh(laptop);
    await refresh(laptop); // replay on the laptop family

    expect((await refresh(phone)).status).toBe(200);
  });

  test('10 refreshes with the SAME cookie at the same moment -> exactly one 200 (atomic, like Day 3)', async () => {
    const { cookie } = await loggedIn();
    const results = await Promise.all(Array.from({ length: 10 }, () => refresh(cookie)));
    const ok = results.filter((r) => r.status === 200);
    expect(ok).toHaveLength(1);
  });
});

describe('POST /api/auth/logout and /logout-all', () => {
  test('logout -> 204, cookie cleared, and that refresh token no longer works', async () => {
    const { cookie } = await loggedIn();

    const res = await logout(cookie);

    expect(res.status).toBe(204);
    expect(refreshCookieLine(res)).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect((await refresh(cookie)).status).toBe(401);
  });

  test('logout twice, or with no cookie at all -> still 204 (safe to repeat)', async () => {
    const { cookie } = await loggedIn();
    expect((await logout(cookie)).status).toBe(204);
    expect((await logout(cookie)).status).toBe(204);
    expect((await logout()).status).toBe(204);
  });

  test('logout does NOT kill the current access token: it lives until its 15 min run out', async () => {
    const { res, cookie } = await loggedIn();
    await logout(cookie);
    expect((await me(res.body.token)).status).toBe(200); // the known trade-off of stateless JWTs
  });

  test('logout-all ends every device of that user, but not other users', async () => {
    const { res: laptop, cookie: laptopCookie } = await loggedIn();
    const phoneCookie = refreshCookie(await login());
    const other = await registerUser('PROVIDER');
    const otherCookie = refreshCookie(
      await request(app).post('/api/auth/login').send({ email: other.user.email, password: 'password123' })
    );

    const res = await request(app).post('/api/auth/logout-all').set(auth(laptop.body.token));

    expect(res.status).toBe(204);
    expect((await refresh(laptopCookie)).status).toBe(401);
    expect((await refresh(phoneCookie)).status).toBe(401);
    expect((await refresh(otherCookie)).status).toBe(200);
  });

  test('logout-all without an access token -> 401', async () => {
    expect((await request(app).post('/api/auth/logout-all')).status).toBe(401);
  });
});
