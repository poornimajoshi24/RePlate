// Runs before every test file. Tests never read backend/.env, so they get their own
// fake secret here (it only has to exist; it protects nothing).
process.env.JWT_SECRET = 'test-secret-not-for-real-use';
process.env.JWT_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_DAYS = '7';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
// Day 7: high limit so ordinary auth tests never trip it. security.test.js sets its own low limit.
process.env.LOGIN_MAX_FAILS = '1000';
process.env.LOGIN_WINDOW_MINUTES = '15';
