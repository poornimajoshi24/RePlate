import express from 'express';
import listingsRouter from './routes/listings.js';

const app = express();

// Parses JSON request bodies into req.body (only when Content-Type is application/json)
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/listings', listingsRouter);

export default app;
