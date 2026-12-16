import bcrypt from 'bcryptjs';
import User, { SIGNUP_ROLES } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { issueTokens } from './token.service.js';

// Cost factor 10 = bcrypt runs 2^10 rounds. Slow on purpose (~70 ms): fine for one login,
// painful for an attacker trying billions of guesses on a stolen database.
const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;

export async function register(body = {}) {
  const { name, email, password, role } = body;

  // Checked here, not in the schema, because the schema only ever sees the HASH,
  // and a hash is always 60 characters long.
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(`password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
  }
  // Role is whitelisted so nobody can send { role: 'ADMIN' } and promote themselves.
  if (!SIGNUP_ROLES.includes(role)) {
    throw new AppError(`role must be one of: ${SIGNUP_ROLES.join(', ')}`, 400);
  }

  // bcrypt adds a random SALT to every password before hashing, so two users with the
  // password "biryani123" get completely different hashes (no lookup tables, no "same hash = same password").
  const hash = await bcrypt.hash(password, SALT_ROUNDS);

  // Only these 4 fields are copied (mass-assignment protection, same idea as listings).
  // A duplicate email is rejected by the unique index -> error code 11000 -> 409 in errorHandler.
  const user = await User.create({ name, email, password: hash, role });
  return { user, ...(await issueTokens(user)) }; // { user, accessToken, refreshToken }
}

export async function login(body = {}) {
  const { email, password } = body;
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new AppError('email and password are required', 400);
  }

  // The password field is hidden by default (select: false), so ask for it here, only here.
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');

  // SAME message for "no such email" and "wrong password", so an attacker can't use
  // the login form to find out which emails are registered.
  const ok = user && (await bcrypt.compare(password, user.password));
  if (!ok) {
    throw new AppError('Invalid email or password', 401);
  }

  return { user, ...(await issueTokens(user)) }; // { user, accessToken, refreshToken }
}
