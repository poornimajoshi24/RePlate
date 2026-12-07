import { describe, test, expect, beforeAll, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import { createListing } from '../helpers/factories.js';

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

const claim = (id, claimedBy) => request(app).patch(`/api/listings/${id}/claim`).send({ claimedBy });

describe('PATCH /api/listings/:id/claim', () => {
  test('first claim -> 200 with status, claimedBy and claimedAt', async () => {
    const listing = await createListing();
    const res = await claim(listing._id, 'Robin Hood Army');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'CLAIMED', claimedBy: 'Robin Hood Army' });
    expect(res.body.data.claimedAt).toBeDefined();
  });

  test('no claimedBy (or only spaces) -> 400', async () => {
    const listing = await createListing();
    expect((await request(app).patch(`/api/listings/${listing._id}/claim`).send({})).status).toBe(400);
    expect((await claim(listing._id, '   ')).status).toBe(400);
  });

  test('second NGO -> 409, and the first NGO keeps the food', async () => {
    const listing = await createListing();
    await claim(listing._id, 'Robin Hood Army');

    const res = await claim(listing._id, 'Feeding India');
    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot claim: this listing is CLAIMED');

    const inDb = await Listing.findById(listing._id);
    expect(inDb.claimedBy).toBe('Robin Hood Army');
  });

  test('claiming a CANCELLED listing -> 409', async () => {
    const listing = await createListing();
    await request(app).patch(`/api/listings/${listing._id}/cancel`);
    expect((await claim(listing._id, 'Feeding India')).status).toBe(409);
  });

  test('unknown id -> 404, malformed id -> 400', async () => {
    expect((await claim('64b000000000000000000000', 'X')).status).toBe(404);
    expect((await claim('abc', 'X')).status).toBe(400);
  });
});

// ─── The Day 3 race, now an automatic test ─────────────────────────────────────
// Same idea as `npm run race`, but: no server to start, no Atlas, runs on every `npm test`,
// and it FAILS loudly if someone ever brings back read -> check -> write.
describe('race: many NGOs claim the same listing at the same moment', () => {
  test('exactly one wins, everyone else gets 409, and the DB agrees with the winner', async () => {
    const N = 20;
    const listing = await createListing();

    // Build all N requests first, then await them together, so they are in flight at the same time.
    const responses = await Promise.all(
      Array.from({ length: N }, (_, i) => claim(listing._id, `NGO ${i + 1}`))
    );

    // Compare plain status numbers, so a failure prints [200, 200, 409, ...] instead of 20 huge objects.
    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(N - 1);

    const inDb = await Listing.findById(listing._id);
    expect(inDb.status).toBe('CLAIMED');
    const winner = responses.find((r) => r.status === 200);
    expect(inDb.claimedBy).toBe(winner.body.data.claimedBy);
  });
});
