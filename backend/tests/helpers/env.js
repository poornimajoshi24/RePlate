// Runs before every test file. Tests never read backend/.env, so they get their own
// fake secret here (it only has to exist; it protects nothing).
process.env.JWT_SECRET = 'test-secret-not-for-real-use';
process.env.JWT_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_DAYS = '7';
