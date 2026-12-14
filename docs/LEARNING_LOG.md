# Learning Log (written by me, in my own words)

<!-- Template per day:
## Day N · date · topic
- What I learned:
- What I broke and what happened:
- How I fixed it:
- Interview answer in my own words:
-->
DAY 1: Request Lifecycle, Layered Architecture & Central Error Handling
Status: Completed
Recall Score: 5/5
1. What I learned

Understood the Express request lifecycle: Middleware → Routes → Controllers → Services → Models → MongoDB.
Routes map HTTP methods and URLs to controller functions.
Controllers handle HTTP requests and responses using req and res.
Services contain reusable business logic and should not depend on Express.

Models define document structure, schema rules and database operations through Mongoose.

Important technical concepts

Middleware execution order and next().
express.json() parses incoming JSON request bodies.
Express 5 automatically forwards rejected promises from async route handlers.
Error-handling middleware requires four parameters: (err, req, res, next).
AppError handles intentional application errors.
Mongoose ValidationError and CastError.
Mass-assignment protection through explicit field selection.
HTTP status codes:
400: Invalid client request.
404: Requested resource not found.
500: Unexpected server-side error.
Separation of app.js and server.js for easier testing and startup management.

Fail-fast database connection principle.

Practical debugging

Moved express.json() below routes and observed a 500 error because req.body was undefined.
Removed the fourth error-handler parameter and observed Express's default error response instead of our custom JSON.

Passed the entire request body to Listing.create() and explored the mass-assignment vulnerability.

Interview preparation
Practised explaining:

Complete backend request lifecycle.
Why controllers and services are separate.

Centralized error handling and HTTP 400, 404 and 500.

Self-assessment
Recall questions: 5/5
Areas to revisit:

Practically verify fail-fast MongoDB connection using server.js.
Revisit error propagation and middleware ordering.
Restore and verify all intentionally modified code.

Final takeaway
I learned that good backend architecture is not just about making APIs work. It is about separating responsibilities, protecting business rules, handling failures predictably and writing reusable code.

## Day 2 — Listing Lifecycle & Pagination (2 Dec 2026)

1. Implemented a State Machine to control valid listing status transitions using `canTransition()` and `assertTransition()`, with 409 Conflict for invalid transitions.
2. Added `expiresAt` and lazy expiry using `updateMany()` to mark overdue AVAILABLE listings as EXPIRED.
3. Implemented PATCH editing with mass-assignment protection, `findOneAndUpdate()` and `runValidators: true`; cancellation uses soft deletion.
4. Implemented query validation, whitelisted filters and sorting, and offset pagination using `skip()` and `limit()`.
5. Used `Promise.all()` to execute independent database queries concurrently; understood the limitations of offset pagination and lazy expiry.

## Day 3 — Atomic Claim & Race Conditions (3 Dec 2026)

1. Race condition: Multiple requests access or modify shared data concurrently, and the outcome depends on timing.
2. Node.js: Single-threaded Node.js can experience races because asynchronous operations allow requests to overlap.
3. Atomic claim: MongoDB's conditional `findOneAndUpdate()` performs compare-and-set on one document.
4. Conflict handling: 404 means missing listing; 409 means an invalid state transition. Atomic cancellation prevents lost updates.
5. Concurrency concepts: Single-document atomicity, optimistic vs pessimistic concurrency, transactions for multiple documents, and idempotency for retries.

## Day 5 — Auth: users, bcrypt, JWT (14 Dec 2026)

1. `bcrypt.compare()` is needed instead of hashing again and comparing, because bcrypt adds a new random salt every time it hashes.
2. `unique: true` creates a MongoDB unique index; it is not a normal Mongoose validator (duplicate → error 11000 → 409).
3. Defense in depth: both `select: false` and a `toJSON` transform keep the password hash out of responses.
4. The `protect` middleware puts the logged-in user on `req.user`, and `next()` passes control to the controller.
5. Verifying the JWT alone is not enough: checking MongoDB means a deleted user's valid token is rejected.
6. Practised finding security failures by breaking the auth logic on purpose and seeing the consequences.
7. Connected auth with earlier topics: layered architecture, middleware, mass-assignment protection, database constraints and integration tests.
