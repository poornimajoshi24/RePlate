# Day 5 · Mon 14 Dec · Auth: users, roles, bcrypt, JWT

**Slot:** 3:30–6:30 PM (3 hrs incl. notes) · **Where we are:** Day 5 of 35 · next: Day 6 (Tue 15 Dec) refresh tokens + cookies

## Why today exists (the problem)
Until Day 4, RePlate trusted whatever the client typed:
- `PATCH /claim` with `{ "claimedBy": "Robin Hood Army" }`: **anyone** could claim food in **any** NGO's name.
- `POST /api/listings`: anyone on the internet could post fake food, and we didn't even know who posted it.

So today the server learns **who is calling**. That is **authentication** ("who are you?").
**Authorization** ("are you *allowed* to do this?", e.g. only NGOs claim, only the owner edits) is **Day 7**.

## What was built (commit "Day 5: ...")

```
Register / login                                      Every protected request
────────────────                                      ───────────────────────
POST /api/auth/register  { name, email, password, role }
  └─ bcrypt.hash(password) ─▶ users collection          PATCH /api/listings/:id/claim
  └─ signToken(user) ─▶ { token: "eyJ..." }               Header: Authorization: Bearer eyJ...
                                                            │
POST /api/auth/login  { email, password }                  ▼
  └─ find user ─▶ bcrypt.compare ─▶ { token }           protect middleware
                                                          ├─ no / bad / expired token ─▶ 401
GET /api/auth/me  (Bearer token) ─▶ my profile            ├─ user deleted since? ─▶ 401
                                                          └─ ok: req.user = user ─▶ controller
```

| File | What it is and why |
|---|---|
| `src/models/User.js` | **New.** `name`, `email` (unique index, lowercased), `password` (only the **hash**, `select: false` so it never comes back from `find()`), `role` (`PROVIDER` or `NGO`). A `toJSON` rule deletes the password from every response as a second safety net. |
| `src/services/auth.service.js` | **New.** `register`: password ≥ 8 chars, role whitelisted (nobody can sign up as ADMIN), `bcrypt.hash(password, 10)`, create user, return a token. `login`: find by email, `bcrypt.compare`, **same 401 message** for "unknown email" and "wrong password". |
| `src/utils/jwt.js` | **New.** `signToken(user)` → JWT with `{ sub: userId, role }`, valid **15 min**. `verifyToken` checks signature + expiry. `assertJwtConfig` for startup. |
| `src/middlewares/protect.js` | **New.** Reads `Authorization: Bearer <token>`, verifies it, loads the user from the DB, sets `req.user`. Any problem → **401**. |
| `src/controllers/auth.controller.js`, `src/routes/auth.routes.js` | **New.** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`. |
| `src/routes/listing.routes.js` | `protect` added in front of **create, edit, cancel, claim**. `GET` stays **public** (anyone can see available food). |
| `src/models/Listing.js` | New `provider` (user id, required). `claimedBy` changed from a typed **name** (String) to a **user id** (ObjectId, `ref: 'User'`). |
| `src/services/listing.service.js` + controller | `createListing(body, req.user)` sets `provider` from the token. `claimListing(id, req.user)`: claimer = token's user, **body ignored**. |
| `src/middlewares/errorHandler.js` | Mongo duplicate-key error (code **11000**, e.g. email already registered) → **409**. |
| `src/server.js` | Fail fast: no `JWT_SECRET` → `Startup failed` and exit (same idea as the DB check on Day 1). |
| `.env.example`, `package.json` | `JWT_SECRET`, `JWT_EXPIRES_IN=15m`. New packages **`bcryptjs`** (bcrypt in pure JS: same algorithm, no C++ build on your Mac) and **`jsonwebtoken`**. Jest `setupFiles` → `tests/helpers/env.js` gives tests their own fake secret. |
| `tests/integration/auth.test.js` | **New, 20 tests**: hash stored (not the password), salt (same password → different hashes), duplicate email 409, ADMIN / short password / bad email → 400, login 200 / 401, same message for both 401s, NoSQL-injection login → 400, `/me` with no token / forged token / **edited** token / expired token / deleted user → 401. |
| `tests/helpers/factories.js`, `claim.test.js`, `listings.test.js` | `registerUser(role)` + `auth(token)` helpers. All old tests now log in first. New: no token → 401, `provider`/`claimedBy` from the body are ignored, GET works without a token. The race test now uses **20 different logged-in NGOs**. |
| `scripts/race-claim.js` | Registers 1 provider + N NGOs first, then fires the N claims together. |

Key decisions (interview material):
- **Hash, never encrypt, never store plain.** Encryption can be reversed with a key; a hash can't. On login we hash the typed password again and compare (`bcrypt.compare`).
- **Why bcrypt and not SHA-256?** SHA-256 is built to be *fast* (billions per second on a GPU). bcrypt is *slow on purpose* (cost 10 ≈ 70 ms) and has a **salt** built in, so leaked hashes are very expensive to crack and two users with the same password get different hashes.
- **JWT = signed, not secret.** Anyone can decode the payload (try it on jwt.io). Nobody can *change* it without `JWT_SECRET`, because the signature breaks (we test this: edited role → 401). So: put ids in it, never passwords.
- **Stateless.** The server keeps no session list; the token itself proves who you are. Good: any server can check it (scales). Bad: you can't easily "cancel" a token before it expires. That's why it lives only **15 minutes**, and why Day 6 adds a refresh token + logout.
- **Identity comes from the token, never the body.** `provider` and `claimedBy` are set from `req.user`. Same idea as mass-assignment protection from Day 1.
- **401 vs 403.** 401 = "I don't know who you are" (today). 403 = "I know who you are, but you're not allowed" (Day 7).
- **Same error for wrong email and wrong password**, so the login form can't be used to discover who is registered.
- **`protect` re-checks the DB.** A token for a deleted user is rejected.

Claude ran everything in its own sandbox: **5 suites, 78 tests passed** (was 55: 54 + your own pagination test). To prove the tests can fail, Claude removed `protect` from `POST /api/listings`: **22 tests went red**, restored → green. `npm run race -- 10` against a running server: ✅ SAFE.

> **Old listings in Atlas** (from Days 1–4) have no `provider` and a text `claimedBy`. They still load fine (the old text name is just not shown). You can leave them or delete them yourself in the Atlas UI; nothing depends on them.

## Task A: set up and verify (40 min)
**Where:** Terminal on your laptop.

1. Push (two commits from Claude today: your Day 4 test, then Day 5; plus yesterday's plan commit):
```bash
cd ~/Desktop/RePlate
git push origin main
```
2. Install the 2 new packages:
```bash
cd backend
npm install
```
3. Make your secret and put it in `.env`. Run this, copy the long output:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Open `backend/.env` in VS Code and add two lines at the bottom (paste your own string):
```
JWT_SECRET=paste-the-long-string-here
JWT_EXPIRES_IN=15m
```
`.env` is in `.gitignore`, so the secret never goes to GitHub. Never paste it into ChatGPT either.

4. Tests:
```bash
npm test
```
Expected: `Test Suites: 5 passed` · `Tests: 78 passed`.

5. Try it by hand. Tab 1: `npm run dev`. Tab 2:
```bash
# register a provider (copy the "token" value from the answer)
curl -s -X POST localhost:5001/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Hotel Lalit","email":"lalit@test.com","password":"biryani123","role":"PROVIDER"}'

TOKEN=paste-the-token-here

# who am I?
curl -s localhost:5001/api/auth/me -H "Authorization: Bearer $TOKEN"

# post food WITH the token -> 201, look at "provider"
curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"foodName":"Dal makhani","quantity":30,"unit":"plates","expiresAt":"2026-12-14T23:00:00+05:30"}'

# post food WITHOUT the token -> 401
curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" \
  -d '{"foodName":"Fake food","quantity":1,"expiresAt":"2026-12-14T23:00:00+05:30"}'

# wrong password -> 401 "Invalid email or password"
curl -s -X POST localhost:5001/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"lalit@test.com","password":"wrongpass1"}'
```
(If `expiresAt` is already past when you run it, change it to a later time today.)

6. Paste your token into **jwt.io**. Read the payload: `sub`, `role`, `iat`, `exp`. Notice there's no password, and that jwt.io could read it **without** your secret.
7. Atlas → `users` collection: find Hotel Lalit. The `password` field starts with `$2b$10$`. That's the hash.
8. `npm run race` (server still running in tab 1) → ✅ SAFE, now with 10 logged-in NGOs.

## Task B: learn with ChatGPT (60 min)
**Where:** chatgpt.com, **new chat**. Attach from `RePlate/backend/`:
`src/models/User.js`, `src/services/auth.service.js`, `src/utils/jwt.js`, `src/middlewares/protect.js`, `src/routes/listing.routes.js`, `tests/integration/auth.test.js`.
Paste the prompt at the bottom. Do Task C when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (50 min)
Write your prediction BEFORE running `npm test`. Undo after each: `git checkout -- .`

1. **Store the real password.** In `auth.service.js` `register`, change `password: hash` to `password: password`. Predict: does register still work? Which test fails? Then: does **login** still work? (Read `bcrypt.compare`: what does it expect as its 2nd argument?)
2. **Forget `select: false`.** Undo. In `User.js`, remove `select: false` **and** the whole `userSchema.set('toJSON', ...)` block. Predict which test fails and what a client would now see in `/me`.
3. **Leak which emails exist.** Undo. In `login`, split the check into two: no user → `'No account with this email'`, wrong password → `'Wrong password'`. Predict which test fails. Why is this a security problem even though both are still 401?
4. **Forget the route guard.** Undo. In `listing.routes.js`, remove `protect, ` from the **claim** route only. Predict: 401? 500? Which tests fail and why? (Hint: what is `req.user` now, and what does `claimListing` do with it?)
5. **Think (no code):** A user's token is stolen at 4:00 PM. With today's code, what can the thief do, and until when? What would you need to stop them **right now**? (This is tomorrow's topic.)

## Task D: interview + recall (30 min, in the ChatGPT chat) + commit
- Q1: "How does login work in your project, from the request to the token?"
- Q2: "How do you store passwords? Why bcrypt and not SHA-256 or encryption?"
- Q3: "What is a JWT? Can the user read it? Can they change their role inside it?"
- Q4: "JWT vs server sessions: which did you use, and what is the downside?"
- Q5: "401 vs 403: what's the difference? Which does your API return when?"

Then 3–5 lines **in your own words** at the end of `docs/LEARNING_LOG.md`, and commit + push it (Part C in chat).

## STOP POINT
**DAY 5 COMPLETE** when: 78 tests green on your Mac, `.env` has your JWT_SECRET, the curl flow worked (201 with token, 401 without), you saw your token on jwt.io and the hash in Atlas, breaks 1–4 done with predictions, learning log pushed.
Then tell Claude "Day 5 done" + your answer to break 5. **Day 6 = refresh tokens, httpOnly cookies, logout.**

Still open from Day 4 (do on **Sunday 20 Dec**, catch-up): Day 4 breaks 1–3 + learning log, Day 4 break 5 and Day 3 break 4 answers.

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Done so far: Day 1 layered architecture (routes → controllers → services → models), central error handling, AppError, 400/404/500, app.js/server.js split. Day 2 listing state machine with 409, expiresAt + lazy expiry, atomic edit, soft-delete cancel, filters + pagination. Day 3 atomic claim with one conditional `findOneAndUpdate`, race conditions. Day 4 automatic tests with Jest + Supertest + in-memory MongoDB. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. Until today anyone could claim food in any NGO's name by typing `{ "claimedBy": "Robin Hood Army" }`, and anyone could post fake listings. What goes wrong in real life?
2. Concept in plain words, then an analogy (e.g. a hotel: reception checks your ID once and gives you a key card; the card opens your room until checkout; the card has no copy of your ID), then the technical terms.
3. Code walkthrough. Go through the files I attached: `User.js` (unique index, lowercase, `select: false`, toJSON), `auth.service.js` (hash on register, compare on login, same error message), `jwt.js` (`sub`, `role`, `expiresIn: 15m`, secret from env), `protect.js` (Bearer header, verify, DB re-check, `req.user`, `next()`), `listing.routes.js` (which routes are protected and why GET is public), and 2–3 tests from `auth.test.js` (forged token, edited token, expired token). The 2–3 lines that matter most and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 5 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (refresh tokens + httpOnly cookies + logout are tomorrow, Day 6; roles/ownership checks, helmet, CORS and login rate limiting are Day 7: mention each only as a one-line "later" pointer), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 5: authentication with users, roles, bcrypt and JWT.**
Context: `POST /api/auth/register` (name, email, password ≥ 8, role PROVIDER or NGO; ADMIN can't be chosen) hashes the password with bcryptjs (cost 10) and returns a JWT. `POST /api/auth/login` finds the user by email, `bcrypt.compare`s, returns a JWT; unknown email and wrong password give the same 401 "Invalid email or password". The JWT payload is `{ sub: userId, role }`, signed with `JWT_SECRET` from `.env`, expires in 15 minutes. The `protect` middleware reads `Authorization: Bearer <token>`, verifies signature + expiry, loads the user from MongoDB (deleted user → 401), sets `req.user`. Create/edit/cancel/claim listing routes use `protect`; GET routes stay public. Listing now has `provider` (user id from the token) and `claimedBy` is the logged-in user's id, never taken from the request body. Duplicate email → Mongo error 11000 → 409. Server refuses to start without JWT_SECRET. 78 tests pass, including forged token, edited payload, expired token → 401.
Must-cover ideas: authentication vs authorization; 401 vs 403; hashing vs encryption; why plain SHA-256 is bad for passwords (fast, GPUs) and why bcrypt (slow on purpose, cost factor, salt built in, rainbow tables); what a salt is and why two users with the same password get different hashes; JWT structure (header.payload.signature, base64url, anyone can decode, nobody can edit without the secret); signing vs encrypting; why no secrets in the payload; `exp`/`iat`; stateless JWT vs server sessions (pros: scale, no session store; con: can't revoke early → short expiry, refresh tokens tomorrow); Bearer header; where the secret lives (.env, never in git or chats); user enumeration (same error message; one-line mention of timing differences); identity from token not body (link to mass assignment); unique index + 11000; `select: false`; NoSQL injection on login (`{ "$ne": null }`) and why we check `typeof`; fail-fast on missing secret.
Breaks: (1) store the plain password instead of the hash, then check whether login still works, (2) remove `select: false` and the toJSON rule, (3) separate error messages for unknown email vs wrong password, (4) remove `protect` from the claim route only (what happens to `req.user`?), (5) think: a token is stolen at 4 PM: what can the thief do and until when, and what would stop them right now?
Interview questions: (1) How does login work, from request to token? (2) How do you store passwords, why bcrypt not SHA-256 or encryption? (3) What is a JWT, can the user read it, can they change their role? (4) JWT vs sessions: which did you use and what's the downside? (5) 401 vs 403?


Understood why bcrypt.compare() is necessary instead of re-hashing and directly comparing passwords: bcrypt generates a new random salt each time.

Learned that unique: true creates a MongoDB unique index, not a normal Mongoose validator.

Implemented defense in depth using both select: false and a toJSON transform to prevent password hash exposure.

Understood how req.user makes the authenticated MongoDB user available to downstream controllers through middleware.

Learned how next() passes control from authentication middleware to the actual route controller.

Understood why JWT verification alone is insufficient: checking MongoDB ensures deleted users cannot continue using valid tokens.

Practised identifying security failures by intentionally breaking authentication logic and understanding their consequences.

Connected authentication concepts with previous backend topics: layered architecture, middleware, mass assignment protection, database constraints and automated integration testing.