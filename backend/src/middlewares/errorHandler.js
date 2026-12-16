import { AppError } from '../utils/AppError.js';

// Express recognises an error handler ONLY by its 4 parameters (err, req, res, next).
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Errors we threw on purpose (404 not found, etc.)
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ success: false, message: err.message });
  }

  // Mongoose schema rules failed (missing foodName, quantity 0, bad unit...) -> client's fault
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ success: false, message: 'Validation failed', errors });
  }

  // Malformed id such as /api/listings/abc -> client's fault, not a server crash
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid ${err.path}: ${err.value}` });
  }

  // Unique index refused a duplicate (e.g. an email that is already registered)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'value';
    return res.status(409).json({ success: false, message: `${field} is already registered` });
  }

  // Broken JSON body sent by the client
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  }

  // Body bigger than the express.json limit (Day 7) -> 413 Payload Too Large
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body too large' });
  }

  // Anything else is OUR bug: log the details, but never leak them to the client.
  console.error(err);
  res.status(500).json({ success: false, message: 'Internal server error' });
}
