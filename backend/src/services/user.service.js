import User, { ROLES } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

// Promote an EXISTING account to ADMIN (Day 7). There is no HTTP route for this on purpose:
// if a route could create admins, one bug in that route = anyone becomes admin.
// Only someone with access to the server + its .env (us) can run scripts/make-admin.js.
export async function promoteToAdmin(email) {
  if (typeof email !== 'string' || !email.trim()) {
    throw new AppError('Usage: npm run make-admin -- <email>', 400);
  }
  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    { $set: { role: ROLES.ADMIN } },
    { returnDocument: 'after' }
  );
  if (!user) throw new AppError(`No user with email ${email}. Register first, then promote.`, 404);
  return user;
}
