# Day 4 · Mon 7 Dec · Automatic tests: Jest + Supertest + in-memory MongoDB

**Slot:** 3:30–6:30 PM · **External material:** none

## What was built (commit "Day 4: ...")
Until today, "does it work?" meant: start the server, open a second tab, type 10 curl commands, read the numbers.
That takes 15 minutes, and nobody does it before every change, so bugs from an old feature come back unnoticed
(a **regression**). Today all those checks became code. One command, about 3 seconds, **54 checks**:

```bash
npm test
```

```
How one integration test runs (no npm run dev, no port 5001, no Atlas, no internet)

  test file ──Supertest──▶ app.js (Express) ──▶ route ──▶ controller ──▶ service ──▶ Mongoose
                                                                                     │
                                                    MongoMemoryServer (real mongod, in RAM) ◀┘
  beforeAll: start the in-memory DB · afterEach: empty it · afterAll: stop it
```

| File | What it is and why |
|---|---|
| `package.json` | New dev dependencies `jest`, `supertest`, `mongodb-memory-server` (dev = needed for building/testing, not in production). New scripts `npm test`, `npm run test:watch`, `npm run test:coverage`. A `"jest"` block: Node environment, 30 s timeout, `transform: {}` (our code is already plain ES modules). |
| `tests/helpers/testDb.js` | Starts a **real MongoDB server in memory** before the tests, empties every collection after **each** test, stops it at the end. |
| `tests/helpers/factories.js` | Small helpers so tests stay short: `validListing({...})` (a good body, override one field), `createListing()` (creates through the API), `insertOverdueListing()` (writes an already-expired listing straight into the DB, the only way to fake "3 hours passed"). |
| `tests/unit/listingStatus.test.js` | **Unit** tests for the state machine: every allowed arrow, every blocked arrow, 409 from `assertTransition`, `statusesThatCanMoveTo`. No DB, no HTTP. |
| `tests/unit/parseListQuery.test.js` | **Unit** tests for query parsing: defaults, string → number, every bad value → 400, and the NoSQL-injection case `?status[$ne]=X`. |
| `tests/integration/listings.test.js` | **Integration** tests through HTTP: health, 404 route, broken JSON, create (201, 400, mass assignment), get (200/404/400), list (filter, pagination, sort), lazy expiry, edit, cancel. |
| `tests/integration/claim.test.js` | Claim rules (200, 400, 409, 404) and **the Day 3 race as an automatic test**: 20 claims at once → exactly one 200, nineteen 409, and the DB names the winner. |
| `src/services/listing.service.js` | `new: true` → `returnDocument: 'after'`. The first test run printed a Mongoose 9 warning that `new` is **deprecated** (still works, will be removed). Same meaning: "give me the document AFTER the update". We changed it with confidence *because* 54 tests went green after the change. That's the point of tests. |
| `.gitignore` | Ignores `coverage/` (a generated report, not source code). |

Key decisions (interview material):
- **Unit vs integration.** Unit = one function alone (fast, exact). Integration = the whole path HTTP → DB (catches wiring bugs: wrong route, missing `express.json()`, wrong status code). We have both. The **test pyramid**: many small unit tests, fewer integration tests, very few slow end-to-end (browser) tests.
- **In-memory MongoDB, not mocks, not Atlas.** A mock (fake `findOneAndUpdate`) can't prove atomicity, it only says what we told it to say. Atlas is slow, needs internet, and tests would delete real data. MongoMemoryServer is a *real* `mongod`, so `$in`, conditional updates and validation behave exactly like production.
- **Supertest uses `app`, not `server`.** This is why Day 1 split `app.js` (builds the app) from `server.js` (connects Atlas + listens on 5001). Tests import `app` without starting anything.
- **Test isolation.** `afterEach` empties the DB, so every test starts clean and the order of tests never matters. A test that passes alone but fails with others is called **flaky**.
- **The race test can fail.** Claude replaced the atomic claim with the old read → check → write and ran it: **14 of 20 NGOs got 200**, test red. Restored → green. A test you have never seen fail proves nothing.
- **Check the DB, not only the response.** Many tests also ask Mongo directly (`countDocuments`, `findById`), because a correct-looking response with a wrong write is still a bug.

Claude ran everything in its own sandbox: **4 suites, 54 tests passed, ~2.5 s**; coverage ~97% of service lines.
**Your run on your Mac is the real test.**

## Task A: install and run (40 min)

**Where:** Terminal, inside your `RePlate` folder on your laptop.

1. Push Day 4's commit:
```bash
cd ~/Desktop/RePlate
git push origin main
```
2. Install the 3 new packages (Claude added them to `package.json`; `npm install` downloads them into `node_modules` on YOUR Mac):
```bash
cd backend
npm install
```
3. Run the tests. **The first run downloads a MongoDB binary (~100 MB) into a cache folder**, so it can take 1–3 minutes once. After that it's ~3 seconds. You do **not** need `npm run dev` running.
```bash
npm test
```
Expected at the end:
```
Test Suites: 4 passed, 4 total
Tests:       54 passed, 54 total
```
A yellow `ExperimentalWarning: VM Modules` line is normal (Jest's ES-module support is still marked "experimental" by Node).

4. Try the other modes:
```bash
npm test -- -t race          # run only tests whose name contains "race"
npm run test:watch           # re-runs on every save; press q to quit
npm run test:coverage        # table: which lines of src/ were executed by tests
```
In the coverage table, find the 2–3 uncovered lines. Open them in VS Code. Why does no test reach them? (Hint: one is the "500 Internal server error" branch.)

5. The server still works as before (sanity check):
```bash
npm run dev            # tab 1
npm run race           # tab 2 → ✅ SAFE
```

## Task B: learn with ChatGPT (45 min)
**Where:** chatgpt.com, **new chat**. Attach from `RePlate/backend/`:
`tests/helpers/testDb.js`, `tests/helpers/factories.js`, `tests/unit/listingStatus.test.js`, `tests/integration/claim.test.js`, `package.json`.
Paste the prompt at the bottom. Do Task C when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (55 min)
Write your prediction BEFORE running. Undo after each: `git checkout -- .`

1. **Bring the race back, watch the test catch it.** In `src/services/listing.service.js`, replace the whole `claimListing` function with:
```js
export async function claimListing(id, body = {}) {
  const listing = await getListingById(id); // 1. READ
  if (!canTransition(listing.status, STATUS.CLAIMED)) {
    throw new AppError(`Cannot claim: this listing is ${listing.status}`, 409); // 2. CHECK
  }
  listing.status = STATUS.CLAIMED; // 3. WRITE
  listing.claimedBy = body.claimedBy;
  listing.claimedAt = new Date();
  return listing.save({ validateModifiedOnly: true });
}
```
Run `npm test`. Predict: which tests go red? How many 200s does the race test report? (Claude saw 14.) Do the *other* claim tests (second NGO → 409) still pass? Why can a bug pass every one-at-a-time test and only fail under concurrency?

2. **Break the error handler.** Undo. In `src/middlewares/errorHandler.js`, delete the whole `CastError` block (the 3 lines with `/api/listings/abc`). Predict which tests fail and what status they get instead of 400. Run it. Read the red output: find "Expected" and "Received".

3. **Break isolation.** Undo. In `tests/integration/listings.test.js`, delete the line `afterEach(clearTestDB);`. Predict which tests fail (hint: any test that counts things). Run it. Then think: why did they pass before, and what is a "flaky test"?

4. **Write your own test (the real skill).** Undo. In `listings.test.js`, inside `describe('GET /api/listings (filters + pagination)'`, add:
```js
test('a page after the last page is empty, not an error', async () => {
  // TODO: create 3 listings
  // TODO: GET /api/listings?limit=2&page=5
  // TODO: expect status 200, data length 0, pagination.hasNextPage false, pagination.total 3
});
```
Fill in the TODOs yourself using the other tests as examples. Make it pass. Then make it fail on purpose (change 3 to 4) to prove it can fail, then fix it back.

5. **Think (no code):** The race test passes on the in-memory DB. Does that *prove* the claim is safe with 3 servers behind a load balancer and Atlas? What does it prove, and what doesn't it?

## Task D: interview + recall (30 min, in the ChatGPT chat) + commit
- Q1: "How do you test your backend? Walk me through one test from request to database."
- Q2: "Unit vs integration tests: what's the difference and which did you write?"
- Q3: "Why an in-memory MongoDB instead of mocking Mongoose or using your real database?"
- Q4: "How do you test a race condition? How do you know the test isn't just passing by luck?"
- Q5: "Your coverage is 97%. Does that mean your code has no bugs?"

Then write 3–5 lines **in your own words** at the end of `docs/LEARNING_LOG.md`, and commit your new test + log (Part C in chat).

## STOP POINT
**DAY 4 COMPLETE** when: `npm test` shows 54 passed on your Mac, coverage table opened, breaks 1–3 done with predictions, your own test (break 4) committed and passing (55 tests), log committed and pushed.
Then tell Claude "Day 4 done" + your answers to break 5 and Day 3's break 4. Day 5 = **auth**: users, roles, bcrypt, JWT.

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Done so far: Day 1 layered architecture (routes → controllers → services → models), central error handling, AppError, 400/404/500, app.js/server.js split. Day 2 listing state machine with 409 for illegal moves, expiresAt + lazy expiry, atomic PATCH edit, soft-delete cancel, filters + offset pagination. Day 3 atomic claim with one conditional `findOneAndUpdate` (compare-and-set), race conditions, `npm run race`. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. What problem do automatic tests solve in RePlate? What goes wrong in real life without them (a feature from Day 3 silently breaks on Day 20, two NGOs drive to the same food)?
2. Concept in plain words, then an analogy (e.g. a checklist a pilot runs before every flight), then the technical terms.
3. Code walkthrough. Go through the files I attached: `testDb.js` (MongoMemoryServer, beforeAll/afterEach/afterAll), `factories.js` (why helpers, why `insertOverdueListing` writes straight to the collection), one unit test (`test.each` tables), and the race test in `claim.test.js` (why `Promise.all`, why compare statuses and also check the DB). Also the `package.json` scripts: why `node --experimental-vm-modules` (Jest + ES modules), `--runInBand`, devDependencies vs dependencies. The 2–3 lines that matter most and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 4 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (auth is tomorrow; CI with GitHub Actions is Day 22 and will run these same tests on every push: mention it only as a one-line "later" pointer), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 4: automatic tests with Jest + Supertest + mongodb-memory-server.**
Context: `npm test` runs 54 tests in ~3 s. Unit tests: the listing state machine (`canTransition`, `assertTransition`, `statusesThatCanMoveTo`) and `parseListQuery`. Integration tests: Supertest sends real HTTP requests to the Express `app` (imported from app.js, no server started), which talks to a real MongoDB running in memory (MongoMemoryServer). `afterEach` empties the DB. The Day 3 race is now a test: 20 parallel claims → exactly one 200, nineteen 409, DB `claimedBy` = the winner. When the claim was replaced with read → check → write, the test failed with 14 winners. The first test run also showed a Mongoose 9 deprecation warning, so `new: true` was changed to `returnDocument: 'after'` and the 54 green tests proved nothing broke.
Must-cover ideas: regression; test pyramid (unit / integration / end-to-end); Arrange–Act–Assert; Jest basics (`describe`, `test`, `expect`, matchers like `toBe` vs `toEqual` vs `toMatchObject`, `test.each`); hooks `beforeAll/afterEach/afterAll`; Supertest and why the app/server split makes it possible; mocks vs fakes vs in-memory real DB (trade-offs); test isolation and flaky tests; why a test must be seen failing (red → green); testing concurrency and its limits (one process, one in-memory DB vs many servers on Atlas); coverage and why 100% coverage ≠ no bugs; checking the DB, not only the response; refactoring safely with tests (the `returnDocument` change); one-line pointer that CI (Day 22) will run `npm test` on every push.
Breaks: (1) bring back read → check → write claim and run `npm test`, (2) delete the CastError branch in errorHandler, (3) delete `afterEach(clearTestDB)`, (4) write my own test: a page after the last page returns 200 with an empty list, then make it fail on purpose, (5) think: does the green race test prove the claim is safe with 3 servers + Atlas?
Interview questions: (1) How do you test your backend? Walk through one test from request to DB. (2) Unit vs integration: what did you write? (3) Why in-memory MongoDB instead of mocks or the real DB? (4) How do you test a race, and how do you know it isn't passing by luck? (5) 97% coverage: does that mean no bugs?
