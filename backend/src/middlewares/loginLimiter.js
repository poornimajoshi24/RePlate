import { rateLimit } from 'express-rate-limit';

// BRUTE-FORCE protection for POST /api/auth/login (Day 7).
// Without it, a script can try 10,000 passwords against one email in a few minutes.
// bcrypt makes each guess slow for US, but nothing stopped the attacker from asking again.
//
// Rule: from one IP address, at most LOGIN_MAX_FAILS failed logins per LOGIN_WINDOW_MINUTES.
// The next attempt gets 429 Too Many Requests until the window is over.
//
// skipSuccessfulRequests: a correct login doesn't use up the budget, so a real user who
// typos once and then logs in is never locked out.
//
// LIMITS of this version (fixed later in the plan):
// - The counters live in this Node process's memory. Restart = counters reset, and with
//   2 servers each one counts separately. Day 21 moves the counters to Redis.
// - It counts per IP. Behind Render's proxy every request looks like it comes from the proxy,
//   so Day 10 (deploy) must set app.set('trust proxy', 1) to see the real client IP.
export function createLoginLimiter() {
  const maxFails = Number(process.env.LOGIN_MAX_FAILS ?? 5);
  const windowMinutes = Number(process.env.LOGIN_WINDOW_MINUTES ?? 15);

  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: maxFails,
    skipSuccessfulRequests: true, // only 4xx/5xx responses count as "failed"
    standardHeaders: 'draft-8', // sends a RateLimit header so clients can see what's left
    legacyHeaders: false, // no old X-RateLimit-* headers
    message: {
      success: false,
      message: `Too many failed logins. Try again in ${windowMinutes} minutes.`,
    },
  });
}
