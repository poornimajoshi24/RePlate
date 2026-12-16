// Make an existing user an ADMIN (Day 7).
//
// Usage (from backend/):   npm run make-admin -- someone@example.com
//
// Register the account normally first (as PROVIDER or NGO), then run this.
// Works from the very next request: `protect` reads the user (and role) fresh from the
// database every time, it does not trust the role written inside the token.

import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { promoteToAdmin } from '../src/services/user.service.js';

const email = process.argv[2];

try {
  await connectDB();
  const user = await promoteToAdmin(email);
  console.log(`Done: ${user.email} is now ${user.role}. Takes effect on their next request.`);
} catch (err) {
  console.error('make-admin failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
