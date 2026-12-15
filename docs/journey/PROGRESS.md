# RePlate: Progress Log

> New Claude session? Say: "Read docs/journey/PROGRESS.md and continue from the next day."

## Key facts
- Build: **1 Dec 2026 → core + deploy by 30 Jan 2027** (buffer to 5 Feb), slot **Mon–Sat 3:30–6:30 PM** (3 hrs incl. side notes), **Sunday = catch-up only** (Rev 3, 14 Dec)
- Dev machine: macOS · Node 22 · MongoDB Atlas · repo: github.com/poornimajoshi24/RePlate
- Port **5001** (5000 is taken by AirPlay on macOS)
- Depth level (stated 30 Nov): know **what + why** of every part well enough for interviews; breadth over textbook depth

## Before the break (Oct)
| When | What | Status |
|---|---|---|
| 2 Oct | Roadmap + diagnostic | HTTP codes, event loop, middleware, async errors: didn't know. Start from foundations |
| 6 Oct | Express server, in-memory listings API, `app.js`/`server.js` split | done |
| 7 Oct | MongoDB via Mongoose: Listing model, `connectDB` fail-fast, `.env.example` | done (was on an unpushed branch) |
| 8 Nov–30 Nov | End-sems, paused | — |

## 30 Nov: cleanup
- Merged unpushed `feature/day2-mongodb` + docs branch into `main`
- New 6-week plan (ROADMAP Rev 2)

## Days
| Day | Date | Topic | Status | Weak spots |
|---|---|---|---|---|
| 1 | Tue 1 Dec | Re-entry + layered architecture (routes → controllers → services → models) + central error handling + schema validation | done (log committed) | fail-fast DB check still to verify; error propagation + middleware order to revisit |
| 2 | Wed 2 Dec | Listing lifecycle: state machine (409), required `expiresAt` + lazy expiry, PATCH edit (atomic, AVAILABLE only), PATCH cancel (soft delete), filters + whitelisted sort + offset pagination | done (log committed) | PATCH curls first failed because `$ID` was unset (new-tab variable); learned curl anatomy + reading JSON responses |
| 3 | Thu 3 Dec | Atomic claim: `PATCH /:id/claim` via one conditional `findOneAndUpdate` (`changeStatusAtomically`, filter built from the state machine), cancel made atomic too, `claimedBy`/`claimedAt`, `npm run race` script | done (race SAFE on Atlas, log written) | mixed up HTTP status code (200) with port (5001); learning log edit didn't save to disk at first |
| 4 | Mon 7 Dec | Automatic tests: Jest + Supertest + mongodb-memory-server. 54 tests (unit: state machine, parseListQuery; integration: every endpoint + Day 3 race as a test: 20 claims → 1×200). `new: true` → `returnDocument: 'after'` (Mongoose 9 deprecation, caught by the test run) | built + pushed; ran on her Mac; own pagination test (page past the end → 200, empty list) committed 14 Dec; breaks + learning log → Sunday 20 Dec | |
| 5 | Mon 14 Dec | Auth: `User` model (unique email, `select: false` password, role PROVIDER/NGO), bcryptjs hash (cost 10), JWT (`sub`, `role`, 15 min), `protect` middleware → 401, `/api/auth/register`, `/login`, `/me`; listings: `provider` + `claimedBy` = user id from token, GET public, writes protected; 11000 → 409; fail-fast on missing JWT_SECRET. 78 tests | built by Claude; her run/breaks/log pending | |
| 6 | Tue 15 Dec | Refresh tokens: `RefreshToken` model (SHA-256 hash, family, revokedAt, TTL index), httpOnly + sameSite strict + path `/api/auth` cookie (7 days), `POST /refresh` (atomic rotation + reuse detection → family revoked), `POST /logout` (204, no protect), `POST /logout-all` (protect). `cookie-parser`, `REFRESH_TOKEN_DAYS`. 96 tests | built by Claude; her run/breaks/log pending | |

## 14 Dec: plan Rev 3
- New schedule from project instructions: Mon–Sat 3:30–6:30, Sunday catch-up only, core + deploy by 30 Jan. ROADMAP.md now has a dated day list (Day 5 → Day 35, finish 18 Jan at full pace).

## Next up
- Day 5 on her side (if not finished): breaks 1–5 + commit her day-05.md notes.
- Day 6 on her side: push, npm install, 96 green, curl cookie-jar flow, breaks 1–5, notes.
- Sunday 20 Dec catch-up: Day 4 breaks 1–3 + learning log; answers to Day 3 break 4 (idempotency) and Day 4 break 5 (multi-server safety).
- Day 7 (Wed 16 Dec): roles + ownership (403), helmet, CORS (credentials for the cookie), login rate limit. Every day adds tests; `npm test` stays green before committing.
