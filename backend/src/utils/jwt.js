import jwt from 'jsonwebtoken';

// A JWT is a signed note: "user <id> with role <role>, valid until <time>".
// Anyone can READ it (it is only base64), but nobody can CHANGE it without the secret,
// because the signature would no longer match. So: never put secrets inside a token.

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set. Add it to backend/.env (see .env.example).');
  }
  return secret;
}

export function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role }, // sub = "subject" = whose token this is
    getSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' } // short life: a stolen token stops working soon
  );
}

// Throws TokenExpiredError / JsonWebTokenError if the token is old, edited or fake.
export function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

// Called once at startup (server.js) so a missing secret fails fast, not on the first login.
export function assertJwtConfig() {
  getSecret();
}
