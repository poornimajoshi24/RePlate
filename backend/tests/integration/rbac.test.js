import { describe, test, expect, beforeAll, beforeEach, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';
import { promoteToAdmin } from '../../src/services/user.service.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import { validListing, createListing, registerUser, auth } from '../helpers/factories.js';

// Day 7: AUTHORIZATION. Three questions, in order:
//   1. Who are you?            protect     -> 401
//   2. Is your ROLE allowed?   restrictTo  -> 403
//   3. Is this listing YOURS?  service     -> 404 (doesn't exist) -> 403 (not yours) -> 409 (wrong status)

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

let owner, otherProvider, ngo;
beforeEach(async () => {
  owner = await registerUser('PROVIDER');
  otherProvider = await registerUser('PROVIDER');
  ngo = await registerUser('NGO');
});

const edit = (id, token, body = { quantity: 5 }) => request(app).patch(`/api/listings/${id}`).set(auth(token)).send(body);
const cancel = (id, token) => request(app).patch(`/api/listings/${id}/cancel`).set(auth(token));
const claim = (id, token) => request(app).patch(`/api/listings/${id}/claim`).set(auth(token));

describe('role checks (restrictTo)', () => {
  test('NGO cannot post a listing -> 403, nothing saved', async () => {
    const res = await request(app).post('/api/listings').set(auth(ngo.token)).send(validListing());
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/only PROVIDER/);
    expect(await Listing.countDocuments()).toBe(0);
  });

  test('provider cannot claim -> 403, listing stays AVAILABLE', async () => {
    const listing = await createListing({}, owner.token);
    const res = await claim(listing._id, otherProvider.token);
    expect(res.status).toBe(403);
    expect((await Listing.findById(listing._id)).status).toBe('AVAILABLE');
  });

  test('NGO cannot edit or cancel -> 403', async () => {
    const listing = await createListing({}, owner.token);
    expect((await edit(listing._id, ngo.token)).status).toBe(403);
    expect((await cancel(listing._id, ngo.token)).status).toBe(403);
  });

  test('no token is still 401 (authentication comes before authorization)', async () => {
    const res = await request(app).post('/api/listings').send(validListing());
    expect(res.status).toBe(401);
  });

  test('cannot sign up as ADMIN -> 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sneaky', email: 'sneaky@test.com', password: 'password123', role: 'ADMIN' });
    expect(res.status).toBe(400);
  });
});

describe('ownership (IDOR protection)', () => {
  test("another provider cannot edit my listing -> 403, data unchanged", async () => {
    const listing = await createListing({ quantity: 40 }, owner.token);
    const res = await edit(listing._id, otherProvider.token, { quantity: 1 });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/another provider/);
    expect((await Listing.findById(listing._id)).quantity).toBe(40);
  });

  test("another provider cannot cancel my listing -> 403", async () => {
    const listing = await createListing({}, owner.token);
    const res = await cancel(listing._id, otherProvider.token);
    expect(res.status).toBe(403);
    expect((await Listing.findById(listing._id)).status).toBe('AVAILABLE');
  });

  test('owner can still edit and cancel', async () => {
    const listing = await createListing({}, owner.token);
    expect((await edit(listing._id, owner.token, { quantity: 7 })).body.data.quantity).toBe(7);
    expect((await cancel(listing._id, owner.token)).body.data.status).toBe('CANCELLED');
  });

  test('order of errors: 404 (missing) before 403 (not yours) before 409 (wrong status)', async () => {
    const missing = new mongoose.Types.ObjectId();
    expect((await edit(missing, otherProvider.token)).status).toBe(404);

    const listing = await createListing({}, owner.token);
    await claim(listing._id, ngo.token); // now CLAIMED, can't be edited by anyone
    expect((await edit(listing._id, otherProvider.token)).status).toBe(403); // not yours wins
    expect((await edit(listing._id, owner.token)).status).toBe(409); // yours, but wrong status
  });
});

describe('ADMIN (promoted with make-admin, never by sign-up)', () => {
  test('admin can cancel anyone\'s listing (moderation)', async () => {
    const admin = await registerUser('NGO');
    await promoteToAdmin(admin.user.email);

    const listing = await createListing({}, owner.token);
    const res = await cancel(listing._id, admin.token); // same old token works: role is read from the DB
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
  });

  test('admin still cannot post or claim (not in those role lists)', async () => {
    const admin = await registerUser('PROVIDER');
    await promoteToAdmin(admin.user.email);
    const listing = await createListing({}, owner.token);
    expect((await request(app).post('/api/listings').set(auth(admin.token)).send(validListing())).status).toBe(403);
    expect((await claim(listing._id, admin.token)).status).toBe(403);
  });

  test('promoteToAdmin with an unknown email -> 404', async () => {
    await expect(promoteToAdmin('nobody@test.com')).rejects.toMatchObject({ statusCode: 404 });
  });
});
