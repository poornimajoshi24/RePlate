# Day 6 · Tue 15 Dec · Refresh tokens, httpOnly cookies, logout

**Slot:** 3:30–6:30 PM (3 hrs incl. notes) · **Where we are:** Day 6 of 35 · next: Day 7 (Wed 16 Dec) roles + ownership, helmet, CORS, login rate limit

## Why today exists (the problem)
Day 5 gave every user one JWT that lives 15 minutes. That leaves two bad choices:
- **Keep it short (15 min):** the user has to type the password again every 15 minutes. Nobody would use the app.
- **Make it long (7 days):** if it's stolen, the thief is the user for 7 days, and we **can't cancel it**. A JWT is stateless: the server keeps no list of tokens, so there is nothing to delete. "Logout" would only mean "the frontend forgets the token"; the thief's copy still works.

Today's fix: **two tokens with two different jobs.**

## What was built (commit "Day 6: ...")

```
Login / register                         Every 15 min (frontend does this quietly)       Logout
────────────────                         ─────────────────────────────────────────       ──────
POST /api/auth/login                     POST /api/auth/refresh                          POST /api/auth/logout
  body  -> { token: ACCESS (JWT,15m) }     Cookie: refreshToken=OLD  (browser adds it)     Cookie: refreshToken=X
  cookie-> refreshToken=R1 (7 days,        1. find hash(OLD), unused + unexpired,           -> mark X revoked in DB
           httpOnly, path /api/auth)          mark it used  (ONE atomic update)             -> clear the cookie
  DB    -> refreshtokens: hash(R1),        2. old already used?  -> REUSE: kill family      -> 204
           family F, expires in 7 days     3. user deleted?      -> 401                    POST /api/auth/logout-all (Bearer)
                                           4. new ACCESS + new cookie R2 (same family F)    -> revoke every token of this user
```

| File | What it is and why |
|---|---|
| `src/models/RefreshToken.js` | **New.** One document per handed-out refresh token: `user`, `tokenHash` (SHA-256, unique), `family` (one per login), `expiresAt`, `revokedAt`. **TTL index** on `expiresAt`: MongoDB deletes expired documents by itself. |
| `src/services/token.service.js` | **New.** `issueTokens(user)` → access JWT + random 80-char refresh token (stored hashed). `rotate(raw)` → one atomic `findOneAndUpdate` marks the old token used and issues a new pair (**rotation**); an already-used token → whole family revoked (**reuse detection**). `revoke(raw)` for logout, `revokeAllForUser(id)` for logout-all. |
| `src/utils/cookies.js` | **New.** `setRefreshCookie` / `clearRefreshCookie` with `httpOnly`, `secure` (production only), `sameSite: 'strict'`, `path: '/api/auth'`, `maxAge` 7 days. |
| `src/controllers/auth.controller.js`, `src/routes/auth.routes.js` | register + login now also set the cookie. New: `POST /refresh`, `POST /logout` (no `protect`: must work with an expired access token), `POST /logout-all` (with `protect`). |
| `src/services/auth.service.js` | `register` / `login` call `issueTokens` instead of `signToken`. |
| `src/app.js` | `cookie-parser` middleware → `req.cookies`. |
| `.env.example`, `tests/helpers/env.js` | `REFRESH_TOKEN_DAYS=7` (Claude already added it to your `.env`). New package **`cookie-parser`** (Claude already installed it). |
| `tests/integration/refresh.test.js` | **New, 18 tests.** Cookie flags; hash stored, not the token; TTL index; refresh → new working access token + new cookie; no / fake / expired cookie / deleted user → 401; a token works only once; **reuse detection** kills the family but not the user's other device; **10 parallel refreshes → exactly one 200**; logout → 204 + cookie cleared + token dead; logout is safe to repeat; access token still works after logout (trade-off); logout-all ends all devices of that user only. |
| `tests/helpers/factories.js` | `refreshCookie(res)` and `refreshCookieLine(res)` read the Set-Cookie header. |

Key decisions (interview material):
- **Access token = short + stateless** (fast, checked without the DB). **Refresh token = long + stateful** (in the DB, so it can be cancelled). You get the speed of JWTs and the control of sessions.
- **Where each one lives.** Access token: in the frontend's memory (a JS variable), sent in the `Authorization` header. Refresh token: **only** in an httpOnly cookie. Page JavaScript can't read it, so an XSS bug can't steal it. `sameSite: 'strict'` + `path: '/api/auth'` stop other sites from using it (CSRF) and keep it off every other request.
- **Why not localStorage?** Any JS on the page (including injected JS from an XSS bug) can read localStorage. That's the attack httpOnly blocks.
- **Rotation.** Every refresh gives a new refresh token and kills the old one. A stolen token is only useful until the real user refreshes once.
- **Reuse detection.** An already-used token coming back means two people hold copies. We can't tell who is the thief, so we end that whole login (family). The real user just logs in again; the thief is out.
- **Atomic rotation.** Same trick as the Day 3 claim: one conditional `findOneAndUpdate`. 10 parallel refreshes with one cookie → exactly one wins (tested).
- **SHA-256 here, bcrypt for passwords.** A refresh token is 40 random bytes: there is nothing to guess, so a fast hash is enough. Passwords are human-chosen and guessable, so they need slow bcrypt.
- **Honest trade-off.** Logout kills the refresh token, but an access token already handed out keeps working for up to 15 minutes (tested). That's why access tokens are short. If you need instant cut-off, you'd keep a blocklist of token ids (`jti`), e.g. in Redis (Day 20+).

Claude ran everything in its own sandbox: **6 suites, 96 tests passed** (78 + 18 new). To prove the tests can fail, Claude removed `revokedAt: null` from the rotate filter (so used tokens still work): **5 tests went red**, restored → green.

## Task A: set up and verify (40 min)
**Where:** Terminal on your laptop.

1. First save your own Day 5 notes (you added them to `day-05.md` but didn't commit them yet), then push everything:
```bash
cd ~/Desktop/RePlate
git add docs/journey/days/day-05.md
git commit -m "Day 5 notes"
git push origin main
```
2. Packages and tests:
```bash
cd backend
npm install
npm test
```
Expected: `Test Suites: 6 passed` · `Tests: 96 passed`.

3. Try it by hand. Tab 1: `npm run dev`. Tab 2. curl can keep cookies in a "cookie jar" file, like a browser does. We keep the jar in your home folder (`~/jar.txt`) so it never ends up in git.
```bash
# log in (use the user you made on Day 5) -> -c saves the cookie into the jar
curl -s -c ~/jar.txt -X POST localhost:5001/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"lalit@test.com","password":"biryani123"}'

# look at the jar: the line starts with #HttpOnly_ and the path is /api/auth
cat ~/jar.txt

# get a new access token: -b sends the cookie, -c saves the NEW one
cp ~/jar.txt ~/old-jar.txt            # keep a copy of the OLD cookie for step 5
curl -s -b ~/jar.txt -c ~/jar.txt -X POST localhost:5001/api/auth/refresh
cat ~/jar.txt                          # the refreshToken value changed (rotation)
```
4. Logout:
```bash
curl -s -i -b ~/jar.txt -c ~/jar.txt -X POST localhost:5001/api/auth/logout   # HTTP 204, Set-Cookie with 1970
curl -s -b ~/jar.txt -X POST localhost:5001/api/auth/refresh                   # 401
```
5. Reuse detection by hand: log in again (step 3's first command), refresh once (keeping `old-jar.txt` as before), then:
```bash
curl -s -b ~/old-jar.txt -X POST localhost:5001/api/auth/refresh   # 401: old token came back
curl -s -b ~/jar.txt -X POST localhost:5001/api/auth/refresh       # 401 too: the whole login was killed
```
6. Atlas → new `refreshtokens` collection: see `tokenHash` (not the real token), `family`, `expiresAt`, and which ones have `revokedAt` set.

## Task B: learn with ChatGPT (60 min)
**Where:** chatgpt.com, **new chat**. Attach from `RePlate/backend/`:
`src/models/RefreshToken.js`, `src/services/token.service.js`, `src/utils/cookies.js`, `src/controllers/auth.controller.js`, `tests/integration/refresh.test.js`.
Paste the prompt at the bottom. Do Task C when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (50 min)
Write your prediction BEFORE running `npm test`. Undo after each: `git checkout -- .`

1. **Let JavaScript read the cookie.** In `cookies.js`, change `httpOnly: true` to `false`. Predict which test fails. Then: if an attacker injects `<script>` into our page, what can they now do with `document.cookie`?
2. **Send the refresh token in the body too.** In `auth.controller.js` `login`, add `refreshToken` to the JSON: `{ success: true, token: accessToken, refreshToken, data: user }`. Predict which test fails, and why this undoes the point of the cookie.
3. **Forget rotation.** In `token.service.js` `rotate`, remove `revokedAt: null, ` from the `findOneAndUpdate` filter. Predict how many tests fail and name two of them. What can a thief with a copied cookie now do?
4. **Fake logout.** In `auth.controller.js` `logout`, delete the line `await tokenService.revoke(...)` (keep `clearRefreshCookie`). Predict: does logout still return 204? Which test fails? Why isn't deleting the cookie in *your* browser enough?
5. **Think (no code):** (a) The user has RePlate open in two tabs. Both notice the access token expired and call `/refresh` at the same moment with the same cookie. What happens with our code, and what will the user see? How could the frontend avoid it? (b) Your Day 5 break 5 answer: a token stolen at 4:00 PM. What changes now?

## Task D: interview + recall (30 min, in the ChatGPT chat) + commit
- Q1: "Why do you use two tokens? Why not one JWT that lasts 7 days?"
- Q2: "Where do you store each token in the browser, and why not localStorage?"
- Q3: "JWTs are stateless, so how does logout work in your app? What still works after logout?"
- Q4: "What are refresh token rotation and reuse detection?"
- Q5: "Why do you hash refresh tokens with SHA-256 but passwords with bcrypt?"

Then 3–5 lines **in your own words** at the end of this file (`day-06.md`) or `docs/LEARNING_LOG.md`, commit + push.

## STOP POINT
**DAY 6 COMPLETE** when: 96 tests green on your Mac, the curl flow worked (refresh changes the cookie, logout → 204 then 401, reuse → both 401), you saw hashes in `refreshtokens` in Atlas, breaks 1–4 done with predictions, notes pushed.
Then tell Claude "Day 6 done" + your answers to break 5. **Day 7 = roles + ownership (403), helmet, CORS, login rate limit.**

Still open: Day 5 breaks + log (if not finished); **Sunday 20 Dec** catch-up: Day 4 breaks 1–3 + log, Day 4 break 5 and Day 3 break 4 answers.

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Done so far: Day 1 layered architecture, central error handling, AppError. Day 2 listing state machine (409), expiry, atomic edit, soft delete, filters + pagination. Day 3 atomic claim with one conditional `findOneAndUpdate`, race conditions. Day 4 tests with Jest + Supertest + in-memory MongoDB. Day 5 auth: User model, bcrypt, JWT access token (15 min) in the `Authorization: Bearer` header, `protect` middleware, 401. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. With only a 15-minute JWT, users must log in every 15 minutes; with a 7-day JWT, a stolen token works for 7 days and can't be cancelled, and "logout" is fake. What goes wrong in real life?
2. Concept in plain words, then an analogy (e.g. a hotel: a day pass you show at every door (access token) and a membership card kept in the locker at reception that you use only to get a new day pass (refresh token); reception can cancel the membership card), then the technical terms: access vs refresh token, stateless vs stateful, httpOnly / secure / sameSite / path cookie flags, XSS vs CSRF, rotation, reuse detection, token family, TTL index.
3. Code walkthrough. Go through the files I attached: `RefreshToken.js` (tokenHash, family, revokedAt, TTL index), `token.service.js` (`issueTokens`, the atomic `findOneAndUpdate` in `rotate`, reuse detection with `updateMany` on the family, `revoke`, `revokeAllForUser`), `cookies.js` (each flag and what attack it blocks), `auth.controller.js` (access token in body, refresh token only in cookie, why `logout` has no `protect` but `logout-all` does), and 3 tests from `refresh.test.js` (reuse detection, 10 parallel refreshes → one 200, access token still works after logout). The 2–3 lines that matter most and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 6 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (roles/ownership checks with 403, helmet, CORS and login rate limiting are Day 7; the React frontend that calls /refresh is Day 8; deploy with real HTTPS domains and the cookie settings that needs is Day 10; Redis token blocklists are later: mention each only as a one-line "later" pointer), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 6: refresh tokens, httpOnly cookies, logout.**
Context: login and register now return the 15-minute access JWT in the JSON body AND set a cookie `refreshToken` (80 random hex chars, httpOnly, sameSite strict, path /api/auth, secure only in production, 7 days). MongoDB stores only SHA-256(refreshToken) in a `refreshtokens` collection with user, family (one per login), expiresAt (TTL index deletes old ones), revokedAt. `POST /api/auth/refresh` reads the cookie, runs ONE atomic `findOneAndUpdate({ tokenHash, revokedAt: null, expiresAt > now }, { revokedAt: now })`, and returns a new access token + a new refresh cookie in the same family (rotation). If the token exists but was already used → revoke the whole family (reuse detection) → 401. Deleted user → 401. `POST /api/auth/logout` revokes the cookie's token, clears the cookie, 204, works even with no cookie or an expired access token. `POST /api/auth/logout-all` (needs the access token) revokes all of the user's refresh tokens. After logout the old access token still works until its 15 minutes end (known trade-off). 96 tests pass, including 10 parallel refreshes with one cookie → exactly one 200.

Breaks: (1) `httpOnly: false`: which test fails, what can injected JS do with `document.cookie`? (2) also send `refreshToken` in the login JSON body, (3) remove `revokedAt: null` from the rotate filter, (4) logout only clears the cookie and doesn't revoke in the DB, (5) think: two tabs refresh at the same moment with the same cookie: what happens with reuse detection, how could the frontend avoid it? And: a token stolen at 4 PM: what can the thief do now compared to Day 5?
Interview questions: (1) Why two tokens, why not one 7-day JWT? (2) Where do you store each token in the browser, why not localStorage? (3) How does logout work if JWTs are stateless, what still works after logout? (4) What are refresh token rotation and reuse detection? (5) Why SHA-256 for refresh tokens but bcrypt for passwords?




Implemented refresh-token authentication using short-lived access JWTs and long-lived refresh tokens.

Stored only SHA-256 hashes of refresh tokens in MongoDB, with TTL-based cleanup.

Implemented atomic refresh-token rotation, reuse detection and token-family revocation.

Configured httpOnly, secure, sameSite and path cookie flags, along with logout and logout-all.

Tested token rotation, concurrent refresh requests, reuse detection and logout behaviour. All 96 tests pass.
