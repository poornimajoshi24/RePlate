import app from './app.js';
import { connectDB } from './config/db.js';
import { assertJwtConfig } from './utils/jwt.js';

const PORT = process.env.PORT || 5001;

// Fail fast: if the database is unreachable there is no point accepting requests.
try {
  assertJwtConfig(); // no JWT_SECRET -> nobody could log in, so don't even start
  await connectDB();
} catch (err) {
  console.error('Startup failed:', err.message);
  process.exit(1);
}

app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`RePlate API listening on http://localhost:${PORT}`);
});
