import { describe, test, expect, beforeAll, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app.js';
import User from '../../src/models/User.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import { registerUser, auth } from '../helpers/factories.js';

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

const register = (body) => request(app).post('/api/auth/register').send(body);
const login = (body) => request(app).post('/api/auth/login').send(body);
const me = (token) => request(app).get('/api/auth/me').set(auth(token));

const riya = { name: 'Riya', email: 'Riya@Example.com', password: 'biryani123', role: 'PROVIDER' };

describe('POST /api/auth/register', () => {
  test('201 with a token, and the password is never sent back', async () => {
    const res = await register(riya);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.data).toMatchObject({ name: 'Riya', email: 'riya@example.com', role: 'PROVIDER' });
    expect(res.body.data.password).toBeUndefined();
  });

  test('the DB stores a bcrypt hash, not the real password', async () => {
    await register(riya);
    const inDb = await User.findOne({ email: 'riya@example.com' }).select('+password');

    expect(inDb.password).not.toBe('biryani123');
    expect(inDb.password).toMatch(/^\$2[aby]\$10\$/); // bcrypt format: $2b$<cost>$<salt+hash>
  });

  test('same password, two users -> two different hashes (salt)', async () => {
    await register(riya);
    await register({ ...riya, email: 'asha@example.com' });
    const [a, b] = await User.find().select('+password');
    expect(a.password).not.toBe(b.password);
  });

  test('same email again (any capitalisation) -> 409', async () => {
    await register(riya);
    const res = await register({ ...riya, email: 'RIYA@example.com' });
    expect(res.status).toBe(409);
    expect(await User.countDocuments()).toBe(1);
  });

  test.each([
    ['short password', { password: 'short' }],
    ['no password', { password: undefined }],
    ['role ADMIN (self-promotion)', { role: 'ADMIN' }],
    ['no role', { role: undefined }],
    ['bad email', { email: 'not-an-email' }],
    ['no name', { name: undefined }],
  ])('%s -> 400', async (_, override) => {
    const res = await register({ ...riya, ...override });
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('POST /api/auth/login', () => {
  test('right email + password -> 200 with a token for that user', async () => {
    const { user } = await registerUser('NGO', { email: 'ngo@example.com', password: 'feedindia1' });

    const res = await login({ email: 'NGO@example.com', password: 'feedindia1' });

    expect(res.status).toBe(200);
    expect(res.body.data.password).toBeUndefined();
    const payload = jwt.decode(res.body.token); // decode = just read it, no checking
    expect(payload).toMatchObject({ sub: user._id, role: 'NGO' });
    expect(payload.exp - payload.iat).toBe(15 * 60); // valid for 15 minutes
  });

  test('wrong password and unknown email get the SAME 401 message', async () => {
    await registerUser('NGO', { email: 'ngo@example.com', password: 'feedindia1' });

    const wrongPassword = await login({ email: 'ngo@example.com', password: 'guess12345' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'feedindia1' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  test('missing fields -> 400', async () => {
    expect((await login({ email: 'ngo@example.com' })).status).toBe(400);
    expect((await login({})).status).toBe(400);
  });

  test('NoSQL injection in email ({ "$ne": null }) does not log anyone in', async () => {
    await registerUser('NGO');
    const res = await login({ email: { $ne: null }, password: 'password123' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me (the protect middleware)', () => {
  test('valid token -> 200 with my profile', async () => {
    const { user, token } = await registerUser('PROVIDER');
    const res = await me(token);
    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(user._id);
  });

  test('no Authorization header -> 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('token signed with a different secret (forged) -> 401', async () => {
    const { user } = await registerUser('NGO');
    const forged = jwt.sign({ sub: user._id, role: 'NGO' }, 'i-guessed-the-secret');
    const res = await me(forged);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid token');
  });

  test('token whose payload was edited (role NGO -> PROVIDER) -> 401', async () => {
    const { token } = await registerUser('NGO');
    const [header, payload, signature] = token.split('.');
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const edited = Buffer.from(JSON.stringify({ ...data, role: 'PROVIDER' })).toString('base64url');

    const res = await me(`${header}.${edited}.${signature}`);
    expect(res.status).toBe(401);
  });

  test('expired token -> 401 "Token expired"', async () => {
    const { user } = await registerUser('NGO');
    const old = jwt.sign({ sub: user._id, role: 'NGO' }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const res = await me(old);
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/expired/);
  });

  test('valid token, but the user was deleted afterwards -> 401', async () => {
    const { user, token } = await registerUser('NGO');
    await User.deleteOne({ _id: user._id });
    expect((await me(token)).status).toBe(401);
  });
});
