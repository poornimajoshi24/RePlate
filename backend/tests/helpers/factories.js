import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../src/app.js';
import Listing from '../../src/models/Listing.js';

// ─── Users (Day 5) ──────────────────────────────────────────────────────────

let userCounter = 0;

// Register a user THROUGH THE API and return { user, token }.
// Every call gets a new email, so tests never collide on the unique index.
export async function registerUser(role = 'PROVIDER', overrides = {}) {
  userCounter += 1;
  const body = {
    name: `${role} user ${userCounter}`,
    email: `user${userCounter}@test.com`,
    password: 'password123',
    role,
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { user: res.body.data, token: res.body.token };
}

// The header every protected request needs:  .set(auth(token))
export function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

// ─── Listings ───────────────────────────────────────────────────────────────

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
// Pass a provider token to post as that provider; otherwise a fresh provider is registered.
export async function createListing(overrides = {}, token) {
  const providerToken = token ?? (await registerUser('PROVIDER')).token;
  const res = await request(app).post('/api/listings').set(auth(providerToken)).send(validListing(overrides));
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
    provider: new mongoose.Types.ObjectId(), // some provider id; nobody logs in as them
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

// ─── Refresh-token cookie (Day 6) ───────────────────────────────────────────

// Supertest gives us the raw Set-Cookie header lines. Pull out the refreshToken one.
export function refreshCookieLine(res) {
  return (res.headers['set-cookie'] ?? []).find((line) => line.startsWith('refreshToken='));
}

// "refreshToken=abc...; Path=/api/auth; HttpOnly; ..." -> "refreshToken=abc..."
// (exactly what a browser would send back in its Cookie header)
export function refreshCookie(res) {
  return refreshCookieLine(res)?.split(';')[0];
}
