import app from './app.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`AnnaSetu API listening on http://localhost:${PORT}`);
});
