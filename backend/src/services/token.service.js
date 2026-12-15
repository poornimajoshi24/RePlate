import crypto from 'node:crypto';
import RefreshToken from '../models/RefreshToken.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signToken } from '../utils/jwt.js';

// Two tokens, two jobs:
//   ACCESS token  = JWT, 15 min, sent in the Authorization header on every request. Stateless.
//   REFRESH token = random string, 7 days, lives ONLY in an httpOnly cookie, used ONLY to get
//                   a new access token. Stateful: stored (hashed) in MongoDB so we can revoke it.

export function refreshTokenDays() {
  return Number(process.env.REFRESH_TOKEN_DAYS) || 7;
}

export function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

// Called after register / login (new family) and after every refresh (same family).
export async function issueTokens(user, family = crypto.randomUUID()) {
  const refreshToken = crypto.randomBytes(40).toString('hex'); // 80 hex chars, unguessable
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: new Date(Date.now() + refreshTokenDays() * 24 * 60 * 60 * 1000),
  });
  return { accessToken: signToken(user), refreshToken };
}

// POST /api/auth/refresh: trade a valid refresh token for a NEW access token AND a NEW
// refresh token (rotation). The old refresh token is dead after this.
export async function rotate(raw) {
  if (typeof raw !== 'string' || !raw) {
    throw new AppError('Not logged in: no refresh token', 401);
  }
  const tokenHash = hashToken(raw);
  const now = new Date();

  // ONE atomic step: "find this token, only if it is unused and unexpired, and mark it used".
  // Same trick as the Day 3 claim: if two requests send the same token at the same moment,
  // only ONE of them can win this update. The other gets null.
  const current = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now } },
    { returnDocument: 'after' }
  );

  if (!current) {
    // Why did it fail? If the token exists but was ALREADY used/revoked, someone is replaying
    // an old token: maybe a thief who copied it, maybe the real user after the thief refreshed.
    // We can't tell who is who, so we log out that whole login session (the family).
    const old = await RefreshToken.findOne({ tokenHash });
    if (old?.revokedAt) {
      await RefreshToken.updateMany({ family: old.family, revokedAt: null }, { $set: { revokedAt: now } });
    }
    throw new AppError('Refresh token is invalid or expired, please log in again', 401);
  }

  // Same idea as `protect`: the account may have been deleted since this token was made.
  const user = await User.findById(current.user);
  if (!user) {
    throw new AppError('User for this token no longer exists', 401);
  }

  return issueTokens(user, current.family);
}

// POST /api/auth/logout: kill THIS device's refresh token. Safe to call twice.
export async function revoke(raw) {
  if (typeof raw !== 'string' || !raw) return;
  await RefreshToken.updateOne({ tokenHash: hashToken(raw), revokedAt: null }, { $set: { revokedAt: new Date() } });
}

// POST /api/auth/logout-all: "log me out everywhere" (lost phone, changed password).
export async function revokeAllForUser(userId) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
