import { describe, test, expect, beforeAll, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import { createListing, registerUser, auth } from '../helpers/factories.js';

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

// Day 5: no body any more. WHO claims = whoever the token belongs to.
const claim = (id, token) => request(app).patch(`/api/listings/${id}/claim`).set(auth(token));

describe('PATCH /api/listings/:id/claim', () => {
  test('first claim -> 200, claimedBy = the logged-in NGO user id', async () => {
    const listing = await createListing();
    const { user: ngo, token } = await registerUser('NGO');

    const res = await claim(listing._id, token);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'CLAIMED', claimedBy: ngo._id });
    expect(res.body.data.claimedAt).toBeDefined();
  });

  test('no token -> 401, and the listing stays AVAILABLE', async () => {
    const listing = await createListing();
    const res = await request(app).patch(`/api/listings/${listing._id}/claim`);

    expect(res.status).toBe(401);
    expect((await Listing.findById(listing._id)).status).toBe('AVAILABLE');
  });

  test('a claimedBy in the body is ignored (cannot claim in another NGO\'s name)', async () => {
    const listing = await createListing();
    const { user: ngo, token } = await registerUser('NGO');

    const res = await claim(listing._id, token).send({ claimedBy: '64b000000000000000000000' });
    expect(res.body.data.claimedBy).toBe(ngo._id);
  });

  test('second NGO -> 409, and the first NGO keeps the food', async () => {
    const listing = await createListing();
    const first = await registerUser('NGO');
    const second = await registerUser('NGO');
    await claim(listing._id, first.token);

    const res = await claim(listing._id, second.token);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot claim: this listing is CLAIMED');

    const inDb = await Listing.findById(listing._id);
    expect(inDb.claimedBy.toString()).toBe(first.user._id);
  });

  test('claiming a CANCELLED listing -> 409', async () => {
    const { token: providerToken } = await registerUser('PROVIDER');
    const listing = await createListing({}, providerToken);
    await request(app).patch(`/api/listings/${listing._id}/cancel`).set(auth(providerToken));

    const { token } = await registerUser('NGO');
    expect((await claim(listing._id, token)).status).toBe(409);
  });

  test('unknown id -> 404, malformed id -> 400', async () => {
    const { token } = await registerUser('NGO');
    expect((await claim('64b000000000000000000000', token)).status).toBe(404);
    expect((await claim('abc', token)).status).toBe(400);
  });
});

// ─── The Day 3 race, now an automatic test ─────────────────────────────────────
// Same idea as `npm run race`, but: no server to start, no Atlas, runs on every `npm test`,
// and it FAILS loudly if someone ever brings back read -> check -> write.
describe('race: many NGOs claim the same listing at the same moment', () => {
  test('exactly one wins, everyone else gets 409, and the DB agrees with the winner', async () => {
    const N = 20;
    const listing = await createListing();

    // Log in N different NGOs FIRST (slow part, bcrypt), so only the claims are fired together.
    const ngos = [];
    for (let i = 0; i < N; i++) ngos.push(await registerUser('NGO'));

    // Build all N requests first, then await them together, so they are in flight at the same time.
    const responses = await Promise.all(ngos.map((ngo) => claim(listing._id, ngo.token)));

    // Compare plain status numbers, so a failure prints [200, 200, 409, ...] instead of 20 huge objects.
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(N - 1);

    const inDb = await Listing.findById(listing._id);
    expect(inDb.status).toBe('CLAIMED');
    const winner = responses.find((r) => r.status === 200);
    expect(inDb.claimedBy.toString()).toBe(winner.body.data.claimedBy);
  });
});
