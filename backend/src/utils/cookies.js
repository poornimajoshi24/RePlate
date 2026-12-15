import { refreshTokenDays } from '../services/token.service.js';

export const REFRESH_COOKIE = 'refreshToken';

// What each option protects against:
//   httpOnly  -> JavaScript in the page CANNOT read the cookie (document.cookie won't show it),
//                so an XSS bug can't steal the refresh token.
//   secure    -> sent only over HTTPS (on in production; off on localhost, which is plain http).
//   sameSite  -> 'strict': the browser doesn't attach it when ANOTHER site sends a request to us,
//                which blocks CSRF (a fake site making your browser call /refresh for you).
//                Day 10 (deploy) re-checks this once frontend and backend have real domains.
//   path      -> the browser sends it ONLY to /api/auth/..., not on every listings request.
//   maxAge    -> browser drops it after 7 days, same as the DB expiry.
function baseOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
  };
}

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, { ...baseOptions(), maxAge: refreshTokenDays() * 24 * 60 * 60 * 1000 });
}

// To delete a cookie, the browser needs the SAME name + path; Express sends an expiry in 1970.
export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, baseOptions());
}
