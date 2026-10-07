import app from './app.js';
import { connectDB } from './config/db.js';

const PORT = process.env.PORT || 5000;

try {
  await connectDB();
} catch (err) {
  console.error('Failed to connect to MongoDB:', err.message);
  process.exit(1);
}

app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`AnnaSetu API listening on http://localhost:${PORT}`);
});
