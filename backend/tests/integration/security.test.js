import { describe, test, expect, beforeAll, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';

// Day 7: helmet, CORS, body size limit, login rate limit.
// The limiter reads LOGIN_MAX_FAILS when the app is loaded, so we set a small limit FIRST
// and then import the app with a dynamic import (normal imports run before any code).
// factories.js imports the app too, so it must also be imported AFTER the line below.
// Jest gives every test file its own copy of the modules, so this low limit stays in this file.
process.env.LOGIN_MAX_FAILS = '3';
const { default: app } = await import('../../src/app.js');
const { registerUser } = await import('../helpers/factories.js');

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('helmet (security headers)', () => {
  test('adds safe headers and hides X-Powered-By', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS', () => {
  test('our frontend origin is allowed, with credentials (cookies)', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  test('another website gets no Access-Control-Allow-Origin, so the BROWSER blocks it', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });

  test('preflight (OPTIONS) for a PATCH with JSON is answered 204', async () => {
    const res = await request(app)
      .options('/api/listings/123/claim')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'content-type,authorization');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });
});

describe('body size limit', () => {
  test('a 20 kb JSON body -> 413', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'x'.repeat(20_000) });
    expect(res.status).toBe(413);
  });
});

describe('login rate limit (3 fails per window in this test file)', () => {
  const login = (password) => request(app).post('/api/auth/login').send({ email: 'asha@test.com', password });

  test('3 wrong passwords -> 401 each, the 4th attempt -> 429 even with the RIGHT password', async () => {
    await registerUser('NGO', { email: 'asha@test.com', password: 'correct-pass' });

    for (let i = 0; i < 3; i++) expect((await login('wrong-pass')).status).toBe(401);

    const blocked = await login('correct-pass');
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/Too many failed logins/);
    expect(blocked.headers.ratelimit).toBeDefined(); // tells the client how long to wait
  });
});
