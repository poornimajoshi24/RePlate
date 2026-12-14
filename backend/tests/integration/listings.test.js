import { describe, test, expect, beforeAll, beforeEach, afterEach, afterAll } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';
import { startTestDB, clearTestDB, stopTestDB } from '../helpers/testDb.js';
import {
  validListing,
  createListing,
  insertOverdueListing,
  hoursFromNow,
  registerUser,
  auth,
} from '../helpers/factories.js';

// INTEGRATION tests: real HTTP request -> route -> controller -> service -> real (in-memory) MongoDB.
// Supertest calls the Express `app` directly. No `npm run dev`, no port 5001, no curl.
// That's why app.js and server.js were split on Day 1: app.js can be imported without starting a server.

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

// Day 5: changing listings needs a login. Before every test, register a fresh provider.
// (afterEach empties the DB, so the user from the previous test is gone.)
let provider; // { user, token }
beforeEach(async () => {
  provider = await registerUser('PROVIDER');
});

describe('GET /api/health', () => {
  test('returns 200 ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('unknown routes and broken input', () => {
  test('unknown route -> 404', async () => {
    const res = await request(app).get('/api/nothing-here');
    expect(res.status).toBe(404);
  });

  test('malformed JSON body -> 400, not a crash', async () => {
    const res = await request(app)
      .post('/api/listings').set(auth(provider.token))
      .set('Content-Type', 'application/json')
      .send('{"foodName": "Rajma",'); // cut-off JSON
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Malformed JSON body');
  });
});

describe('POST /api/listings (create)', () => {
  test('valid body -> 201, saved as AVAILABLE', async () => {
    const res = await request(app).post('/api/listings').set(auth(provider.token)).send(validListing());

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ foodName: 'Veg biryani', quantity: 40, unit: 'plates', status: 'AVAILABLE' });

    // Don't trust only the response: check what is really in the database.
    expect(await Listing.countDocuments()).toBe(1);
  });

  test('missing foodName and quantity 0 -> 400 with both messages', async () => {
    const res = await request(app).post('/api/listings').set(auth(provider.token)).send(validListing({ foodName: undefined, quantity: 0 }));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors).toEqual(
      expect.arrayContaining(['foodName is required', 'quantity must be at least 1'])
    );
    expect(await Listing.countDocuments()).toBe(0); // nothing half-saved
  });

  test('expiresAt in the past -> 400', async () => {
    const res = await request(app).post('/api/listings').set(auth(provider.token)).send(validListing({ expiresAt: hoursFromNow(-1) }));
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('expiresAt must be in the future');
  });

  test('mass assignment: client cannot set status, claimedBy or provider', async () => {
    const res = await request(app)
      .post('/api/listings').set(auth(provider.token))
      .send(validListing({ status: 'PICKED_UP', claimedBy: '64b000000000000000000000', provider: '64b000000000000000000001' }));

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('AVAILABLE');
    expect(res.body.data.claimedBy).toBeUndefined();
    expect(res.body.data.provider).toBe(provider.user._id); // from the token, not the body
  });

  test('no token -> 401 and nothing is saved', async () => {
    const res = await request(app).post('/api/listings').send(validListing());
    expect(res.status).toBe(401);
    expect(await Listing.countDocuments()).toBe(0);
  });

  test('reading stays public: GET works without a token', async () => {
    await createListing({}, provider.token);
    const res = await request(app).get('/api/listings');
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
  });
});

describe('GET /api/listings/:id', () => {
  test('existing id -> 200', async () => {
    const listing = await createListing({}, provider.token);
    const res = await request(app).get(`/api/listings/${listing._id}`);
    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(listing._id);
  });

  test('valid but unknown id -> 404', async () => {
    const res = await request(app).get('/api/listings/64b000000000000000000000');
    expect(res.status).toBe(404);
  });

  test('malformed id -> 400 (CastError), not 500', async () => {
    const res = await request(app).get('/api/listings/abc');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/listings (filters + pagination)', () => {
  test('filters by unit and paginates', async () => {
    for (let i = 1; i <= 5; i++) await createListing({ foodName: `Rice ${i}`, unit: 'kg' });
    await createListing({ foodName: 'Chai', unit: 'litres' });

    const res = await request(app).get('/api/listings?unit=kg&limit=2&page=2');

    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3, hasNextPage: true });
    expect(res.body.data.every((l) => l.unit === 'kg')).toBe(true);
  });
  
  test('page after last page returns 200 with empty list', async () => {
  // Arrange
  await createListing();
  await createListing();

  // Act
  const res = await request(app)
    .get('/api/listings?page=3&limit=1');

  // Assert
  expect(res.status).toBe(200);
  expect(res.body.data).toEqual([]);
});

  test('sort=expiringSoon puts the most urgent food first', async () => {
    await createListing({ foodName: 'Later', expiresAt: hoursFromNow(5) });
    await createListing({ foodName: 'Soonest', expiresAt: hoursFromNow(1) });

    const res = await request(app).get('/api/listings?sort=expiringSoon');
    expect(res.body.data.map((l) => l.foodName)).toEqual(['Soonest', 'Later']);
  });

  test('bad query values -> 400', async () => {
    expect((await request(app).get('/api/listings?limit=500')).status).toBe(400);
    expect((await request(app).get('/api/listings?status=DELETED')).status).toBe(400);
  });
});

describe('lazy expiry', () => {
  test('an overdue AVAILABLE listing shows up as EXPIRED and cannot be claimed', async () => {
    const id = await insertOverdueListing();

    const get = await request(app).get(`/api/listings/${id}`);
    expect(get.body.data.status).toBe('EXPIRED');

    const ngo = await registerUser('NGO');
    const claim = await request(app).patch(`/api/listings/${id}/claim`).set(auth(ngo.token));
    expect(claim.status).toBe(409);
  });
});

describe('PATCH /api/listings/:id (edit)', () => {
  test('edits allowed fields while AVAILABLE', async () => {
    const listing = await createListing({}, provider.token);
    const res = await request(app).patch(`/api/listings/${listing._id}`).set(auth(provider.token)).send({ quantity: 25 });
    expect(res.status).toBe(200);
    expect(res.body.data.quantity).toBe(25);
  });

  test('status is not editable -> 400 "Nothing to update"', async () => {
    const listing = await createListing({}, provider.token);
    const res = await request(app).patch(`/api/listings/${listing._id}`).set(auth(provider.token)).send({ status: 'PICKED_UP' });
    expect(res.status).toBe(400);
  });

  test('schema rules apply to edits too (runValidators)', async () => {
    const listing = await createListing({}, provider.token);
    const res = await request(app).patch(`/api/listings/${listing._id}`).set(auth(provider.token)).send({ quantity: 0 });
    expect(res.status).toBe(400);
  });

  test('cannot edit after it is claimed -> 409', async () => {
    const listing = await createListing({}, provider.token);
    const ngo = await registerUser('NGO');
    await request(app).patch(`/api/listings/${listing._id}/claim`).set(auth(ngo.token));

    const res = await request(app).patch(`/api/listings/${listing._id}`).set(auth(provider.token)).send({ quantity: 3 });
    expect(res.status).toBe(409);
  });
});

describe('PATCH /api/listings/:id/cancel', () => {
  test('AVAILABLE -> CANCELLED, then a second cancel -> 409', async () => {
    const listing = await createListing({}, provider.token);

    const first = await request(app).patch(`/api/listings/${listing._id}/cancel`).set(auth(provider.token));
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('CANCELLED');

    const second = await request(app).patch(`/api/listings/${listing._id}/cancel`).set(auth(provider.token));
    expect(second.status).toBe(409);
  });

  test('cancel is a soft delete: the document is still in the DB', async () => {
    const listing = await createListing({}, provider.token);
    await request(app).patch(`/api/listings/${listing._id}/cancel`).set(auth(provider.token));
    expect(await Listing.countDocuments()).toBe(1);
  });
});
