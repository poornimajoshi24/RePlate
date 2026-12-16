import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import cors from 'cors';
import listingRouter from './routes/listing.routes.js';
import authRouter from './routes/auth.routes.js';
import { notFound } from './middlewares/notFound.js';
import { errorHandler } from './middlewares/errorHandler.js';

const app = express();

// 0. Security middlewares (Day 7). They run first, for every request.
//
// helmet: adds safe HTTP response headers (e.g. X-Content-Type-Options: nosniff,
// Strict-Transport-Security, Content-Security-Policy) and removes "X-Powered-By: Express",
// which told attackers exactly what we run.
app.use(helmet());

// CORS: a browser blocks JavaScript on site A from reading responses from site B, unless B says
// "A is allowed". Our React app (Day 8, http://localhost:5173) and this API (port 5001) are
// different "origins", so the API must name the frontend here.
// credentials: true -> the browser may send/receive our refresh-token COOKIE cross-origin.
// (With credentials, origin can NOT be '*'. It must be the exact frontend URL.)
// CORS is NOT a server lock: curl and Postman ignore it. It only protects users' browsers.
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  })
);

// 1. Body parser. Must run BEFORE the routes, otherwise req.body is undefined.
// limit: refuse bodies bigger than 10 kb (a listing is ~200 bytes), so nobody can send 50 MB of JSON.
app.use(express.json({ limit: '10kb' }));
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
