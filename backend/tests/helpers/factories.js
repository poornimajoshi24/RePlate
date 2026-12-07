import request from 'supertest';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';

// A date `hours` from now, as an ISO string (what a real client would send).
export function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

// Valid listing body. Each test overrides only the field it cares about,
// so it's obvious what the test is about.
export function validListing(overrides = {}) {
  return { foodName: 'Veg biryani', quantity: 40, unit: 'plates', expiresAt: hoursFromNow(3), ...overrides };
}

// Create a listing THROUGH THE API (the same path a real provider uses) and return its body.
export async function createListing(overrides = {}) {
  const res = await request(app).post('/api/listings').send(validListing(overrides));
  if (res.status !== 201) throw new Error(`createListing failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
}

// An AVAILABLE listing whose expiresAt is already in the past.
// The API would never accept this (expiresAt must be in the future), so we write it
// straight into the collection, skipping Mongoose validation. This is how we fake
// "time passed" without waiting 3 hours.
export async function insertOverdueListing() {
  const now = new Date();
  const { insertedId } = await Listing.collection.insertOne({
    foodName: 'Old dal',
    quantity: 10,
    unit: 'servings',
    status: 'AVAILABLE',
    expiresAt: new Date(now.getTime() - 60 * 1000), // 1 minute ago
    createdAt: now,
    updatedAt: now,
  });
  return insertedId.toString();
}
