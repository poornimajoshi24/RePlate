import { AppError } from '../utils/AppError.js';

// AUTHORIZATION by ROLE (Day 7). Always used AFTER `protect`, because it needs req.user.
//
//   router.post('/', protect, restrictTo('PROVIDER'), createListing)
//
// restrictTo(...) is a function that RETURNS a middleware (a "middleware factory"),
// so every route can pass its own list of allowed roles.
//
// 401 vs 403:
//   401 Unauthorized = "I don't know who you are"      (no token / bad token)  -> protect
//   403 Forbidden    = "I know who you are, but no"    (wrong role / not yours) -> here + services
export function restrictTo(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      // A route forgot `protect` before restrictTo. Our bug, so fail loudly in tests.
      throw new Error('restrictTo() used without protect() before it');
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(`Forbidden: only ${allowedRoles.join(' or ')} accounts can do this`, 403);
    }
    next();
  };
}
