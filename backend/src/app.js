import express from 'express';
import cookieParser from 'cookie-parser';
import listingRouter from './routes/listing.routes.js';
import authRouter from './routes/auth.routes.js';
import { notFound } from './middlewares/notFound.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

// 1. Body parser. Must run BEFORE the routes, otherwise req.body is undefined.
app.use(express.json());
// Reads the Cookie header into req.cookies (needed for the refresh token, Day 6).
app.use(cookieParser());

// 2. Routes
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});
app.use('/api/auth', authRouter);
app.use('/api/listings', listingRouter);

// 3. Nothing matched -> 404 (runs only if no route above sent a response)
app.use(notFound);

// 4. Central error handler. Must be LAST and must have 4 parameters.
app.use(errorHandler);

export default app;
