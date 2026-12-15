import mongoose from 'mongoose';

// One document = one refresh token that we handed out (one "logged-in device").
// The ACCESS token (JWT, 15 min) is stateless: we keep no record of it.
// The REFRESH token (7 days) is STATEFUL on purpose: because it lives in the database,
// we can cancel it at any moment. That is what makes logout real.
const refreshTokenSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // We store a SHA-256 HASH of the token, never the token itself.
    // If the database leaks, the attacker gets hashes they can't use as cookies.
    // (SHA-256 is fine here, unlike for passwords: the token is 40 random bytes,
    // so there is nothing to guess. bcrypt's slowness only matters for human passwords.)
    tokenHash: { type: String, required: true, unique: true },

    // Every login starts a new "family". Each refresh replaces the token with a new one
    // in the SAME family. If an old (already used) token shows up again, someone copied it,
    // so we kill the whole family (reuse detection, see token.service.js).
    family: { type: String, required: true, index: true },

    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null }, // set on rotation, logout, or reuse detection
  },
  { timestamps: true }
);

// TTL index: MongoDB itself deletes each document once expiresAt has passed
// (a background job runs about once a minute). No cleanup cron needed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('RefreshToken', refreshTokenSchema);
