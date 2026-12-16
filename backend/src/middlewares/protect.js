import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/jwt.js';

// AUTHENTICATION = "who are you?". Runs BEFORE the controller on protected routes.
// Valid token -> req.user is set and next() runs the controller. Otherwise -> 401.
// AUTHORIZATION = "are you ALLOWED to do this?" -> restrictTo.js (role) + the service (ownership).
export async function protect(req, res, next) {
  // Expected header:  Authorization: Bearer eyJhbGciOi...
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Not logged in: send header "Authorization: Bearer <token>"', 401);
  }

  let payload;
  try {
    payload = verifyToken(token); // checks the signature AND the expiry time
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired, please log in again' : 'Invalid token';
    throw new AppError(message, 401);
  }

  // The token only proves "this user existed when we signed it". Check they still exist
  // (account deleted after the token was issued -> reject).
  const user = await User.findById(payload.sub);
  if (!user) {
    throw new AppError('User for this token no longer exists', 401);
  }

  req.user = user;
  next();
}
