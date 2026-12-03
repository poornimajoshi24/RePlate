# RePlate: Progress Log

> New Claude session? Say: "Read docs/journey/PROGRESS.md and continue from the next day."

## Key facts
- Vacation build: **1 Dec 2026 → ~10 Jan 2027**, project slot **3:30–6:30 PM**, Sunday light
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

## Next up
- Day 4 (Fri 4 Dec): tests with Jest + Supertest + in-memory MongoDB. The Day 3 race becomes an automatic test.
