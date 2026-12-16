# Day 7 · Wed 16 Dec · Roles + ownership, helmet, CORS, login rate limit

**Slot:** 6:00–8:30 PM (2.5 hrs incl. notes) · **Where we are:** Day 7, slot 1 of 22 (Rev 5) · next: Day 8 (Thu 17 Dec) React frontend: auth + provider dashboard · **backend core ends Sat 9 Jan**

## Why today exists (the problem)
After Day 5–6 the API knows **who** you are, but not **what you're allowed to do**. Right now:
- An **NGO** can post a listing, and a **provider** can claim food. Roles exist, nobody checks them.
- **Provider B can edit or cancel provider A's listing** just by knowing its id (ids appear in every GET response). This bug is called **IDOR** (Insecure Direct Object Reference). It is part of **Broken Access Control, #1 in the OWASP Top 10**.
- A script can try **unlimited passwords** on `/login`.
- On Day 8 the React app (port 5173) will call this API (port 5001). The browser will **block** it unless the API allows that origin (**CORS**).

Authentication = "who are you?" (Day 5, 401). **Authorization = "are you allowed?"** (today, 403).

## What was built (commit "Day 7: ...")

```
PATCH /api/listings/:id   (edit)
   │
   ├─ protect            no / bad token ............................ 401  "who are you?"
   ├─ restrictTo(PROVIDER)  you're an NGO ............................ 403  "your ROLE can't"
   └─ service: ONE atomic findOneAndUpdate({ _id, provider: me, status: AVAILABLE })
          matched? -> 200
          no match -> read once, ONLY to pick the message:
                        not found ................................. 404
                        found, but provider ≠ me .................. 403  "not YOUR listing"
                        mine, but status not AVAILABLE ............ 409
```

| Who may do what | PROVIDER | NGO | ADMIN |
|---|---|---|---|
| GET listings | ✓ | ✓ | ✓ (also no login) |
| POST listing | ✓ | 403 | 403 |
| PATCH edit | only own | 403 | 403 |
| PATCH cancel | only own | 403 | **any** (moderation) |
| PATCH claim | 403 | ✓ | 403 |

| File | What it is and why |
|---|---|
| `src/middlewares/restrictTo.js` | **New.** `restrictTo(...roles)` returns a middleware: role not in the list → **403**. A "middleware factory" so each route passes its own roles. Used after `protect` (it needs `req.user`); without `protect` it throws loudly instead of letting everyone in. |
| `src/routes/listing.routes.js` | Every write is now `protect, restrictTo(...), controller` (see table). |
| `src/services/listing.service.js` | **Ownership.** `provider: user._id` is INSIDE the atomic filter for edit; cancel gets `ownerFilter(user)` (empty for ADMIN). `explainMiss()` picks 404 → 403; the caller throws 409. |
| `src/models/User.js` | `ADMIN` role added. `USER_ROLES` = what the DB accepts; `SIGNUP_ROLES` = PROVIDER, NGO only. |
| `src/services/auth.service.js` | `/register` checks `SIGNUP_ROLES`, so `{ role: 'ADMIN' }` → 400. |
| `src/services/user.service.js`, `scripts/make-admin.js` | **New.** `npm run make-admin -- email@x.com` promotes an existing account. No HTTP route can create admins. |
| `src/middlewares/loginLimiter.js` | **New.** `express-rate-limit` on `POST /api/auth/login`: max `LOGIN_MAX_FAILS` (5) **failed** logins per IP per `LOGIN_WINDOW_MINUTES` (15) → **429**. Successful logins don't count. |
| `src/app.js` | `helmet()` (safe headers, hides `X-Powered-By`), `cors({ origin: CLIENT_ORIGIN, credentials: true })`, `express.json({ limit: '10kb' })`. |
| `src/middlewares/errorHandler.js` | Body too large → **413**. |
| `.env.example` + your `.env` | `CLIENT_ORIGIN`, `LOGIN_MAX_FAILS`, `LOGIN_WINDOW_MINUTES`. New packages: `helmet`, `cors`, `express-rate-limit`. |
| `tests/unit/restrictTo.test.js` | **New, 3 tests.** |
| `tests/integration/rbac.test.js` | **New, 12 tests.** Wrong role → 403 for post/claim/edit/cancel; no token still 401; can't sign up as ADMIN; other provider can't edit/cancel (data unchanged); owner still can; **404 → 403 → 409 order**; admin cancels anyone's listing but can't post or claim. |
| `tests/integration/security.test.js` | **New, 6 tests.** helmet headers; CORS allows 5173 with credentials, not other sites; preflight OPTIONS → 204; 20 kb body → 413; **3 wrong passwords, then even the right one → 429**. |

Key decisions (interview material):
- **401 vs 403.** 401 = "I don't know you" (log in). 403 = "I know you, and the answer is no" (logging in again won't help).
- **Role check in a middleware, ownership check in the service.** The role is on `req.user`, so it can be checked before any DB work. Ownership needs the listing from the DB, so it belongs with the data logic.
- **Ownership inside the atomic filter**, not read → compare → write. Same lesson as Day 3: a separate check is a check-then-act gap. The second read only chooses the error message; it never decides anything.
- **Role comes from the DB, not the token.** `protect` loads the user on every request, so `make-admin` (or demoting someone) works on their next request. The token's `role` field is just information.
- **Admins are made on the server, never through an API.** One bug in a "become admin" route = everyone is admin.
- **CORS is not security for the server.** It's the browser protecting *users* from other sites reading our responses with their cookies. curl/Postman ignore it. With `credentials: true` the origin must be exact, never `*`.
- **Rate limit counts only failures, per IP.** Limits of this version: counters live in Node's memory (restart = reset, 2 servers = 2 counters → Redis on Day 21); behind Render's proxy every request looks like one IP → Day 10 must set `app.set('trust proxy', 1)`.

Claude ran everything in its own sandbox: **9 suites, 117 tests passed** (96 + 21 new). Proof the tests can fail: removing `provider: user._id` from the edit filter turned the "another provider cannot edit → data unchanged" test red. (Homework break 2 asks why only ONE test failed.)

## Task A: set up and verify (35 min)
**Where:** Terminal on your laptop.

1. Get the code. Claude committed Day 7 in your folder, so first push it:
```bash
cd ~/Desktop/RePlate
git log --oneline -3        # top line: "Day 7: roles + ownership ..."
git push origin main
```
2. Add 3 lines to `backend/.env` (open it in VS Code, paste at the end, save):
```
CLIENT_ORIGIN=http://localhost:5173
LOGIN_MAX_FAILS=5
LOGIN_WINDOW_MINUTES=15
```
3. Packages and tests:
```bash
cd backend
npm install
npm test
```
Expected: `Test Suites: 9 passed` · `Tests: 117 passed`.

4. Try it by hand. Tab 1: `npm run dev`. Tab 2: register an NGO and try to post food.
```bash
curl -s -X POST localhost:5001/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Feed India","email":"feed@test.com","password":"feedindia1","role":"NGO"}'
# copy the "token" value, then:
NGO=paste-token-here
curl -s -X POST localhost:5001/api/listings -H "Authorization: Bearer $NGO" -H "Content-Type: application/json" \
  -d '{"foodName":"Dal","quantity":5,"expiresAt":"2030-01-01T10:00:00Z"}'
# -> 403 "Forbidden: only PROVIDER accounts can do this"
```
5. Rate limit: run this wrong login 6 times (press ↑ + Enter). 1–5 → 401, the 6th → 429.
```bash
curl -s -i -X POST localhost:5001/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"feed@test.com","password":"wrong"}' | head -1
```
Now restart the server (Ctrl+C, `npm run dev`) and try again: 401, not 429. Note why in your notes (the counter lived in memory).

6. Helmet: `curl -s -I localhost:5001/api/health` → see `X-Content-Type-Options: nosniff` and **no** `X-Powered-By`.
7. Admin: `npm run make-admin -- feed@test.com` (server can keep running). Then in Atlas → `users`, that user's role is `ADMIN`.

## Task B: learn with ChatGPT (50 min)
**Where:** chatgpt.com, **new chat**. Attach from `RePlate/backend/`:
`src/middlewares/restrictTo.js`, `src/routes/listing.routes.js`, `src/services/listing.service.js`, `src/middlewares/loginLimiter.js`, `src/app.js`, `tests/integration/rbac.test.js`.
Paste the prompt at the bottom. Do Task C when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (40 min)
Write your prediction BEFORE running `npm test`. Undo after each: `git checkout -- .`

1. **Forget the role.** In `listing.routes.js`, remove `restrictTo(NGO), ` from the claim route. Predict which test fails. What would a provider gain by claiming food?
2. **Forget ownership.** In `listing.service.js` `updateListing`, remove `provider: user._id, ` from the `findOneAndUpdate` filter. Predict how many tests fail. (Hint: only one does. Why do the other "403 not yours" tests still pass, and why is that one test the one that matters?)
3. **Open CORS wide.** In `app.js`, change `origin: process.env.CLIENT_ORIGIN ?? ...` to `origin: '*'`. Predict which test fails. Then: why can't `*` be used with `credentials: true`?
4. **Count every login.** In `loginLimiter.js`, change `skipSuccessfulRequests: true` to `false`. Predict: does any test fail? What happens to a real user who logs in 5 times in 15 minutes from the college Wi-Fi, where 200 students share one IP?

## Task D: interview + notes (25 min) + commit
- Q1: "What's the difference between 401 and 403? Give an example of each from your project."
- Q2: "How do you stop one provider from editing another provider's listing? What is IDOR?"
- Q3: "Why is the role check a middleware but the ownership check in the service?"
- Q4: "What is CORS? Does it protect your API from attackers?"
- Q5: "How does your login rate limiter work, and what breaks when you run 3 servers?"

Then 3–5 lines **in your own words** at the end of this file, commit + push:
```bash
cd ~/Desktop/RePlate
git add docs/journey/days/day-07.md
git commit -m "Day 7 notes"
git push origin main
```

## STOP POINT
**DAY 7 COMPLETE** when: 117 tests green on your Mac, NGO post → 403 by curl, 6th wrong login → 429, helmet headers seen, make-admin worked, breaks 1–4 done with predictions, notes pushed.
Then tell Claude "Day 8". **Day 8 (Thu 17 Dec) = React frontend: login/register + provider dashboard.**

Anything not finished today → **Sunday 20 Dec**, together with the Days 7–10 quiz and the old items (Day 4 breaks 1–3 + log, Day 3 break 4, Day 4 break 5).

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Done so far: Day 1 layered architecture, central error handling. Day 2 listing state machine (409), atomic edit, soft delete, pagination. Day 3 atomic claim with one conditional `findOneAndUpdate`, race conditions. Day 4 tests (Jest + Supertest + in-memory MongoDB). Day 5 auth: bcrypt, JWT access token, `protect` middleware, 401. Day 6 refresh tokens in httpOnly cookies, rotation, reuse detection, logout. Don't teach JS basics. Interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise. I have about 50 minutes.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. Logged-in users can do anything: NGOs post food, providers claim it, provider B edits provider A's listing by changing the id in the URL, and a script can guess passwords forever. What goes wrong in real life?
2. Concept in plain words, then an analogy (e.g. a hostel: your ID card proves who you are (authentication); the warden's list says students can enter the mess but only staff enter the kitchen (role); you can open only YOUR room (ownership); the guard stops someone after 5 wrong attempts at the gate (rate limit)), then the technical terms: authentication vs authorization, 401 vs 403, RBAC, ownership / IDOR, OWASP "Broken Access Control", middleware factory, helmet / security headers, origin, CORS, preflight (OPTIONS), credentials, brute force, rate limiting, 429.
3. Code walkthrough of the attached files: `restrictTo.js` (why a function that returns a function, why it throws if `req.user` is missing), `listing.routes.js` (which role for which route), `listing.service.js` (`provider: user._id` inside the atomic filter, `ownerFilter` for admin, `explainMiss` and the 404 → 403 → 409 order, and why the second read decides nothing), `loginLimiter.js` (`skipSuccessfulRequests`, per-IP, memory store), `app.js` (helmet, cors with credentials, body limit, middleware order). Also: why there is no API route to create admins, and why `make-admin` works on the next request (protect reads the role from the DB). The 2–3 lines that matter most and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 7 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (the React app that sends requests with cookies is Day 8; deploy, `trust proxy` and real HTTPS domains are Day 10; Redis-based rate limiting across many servers is Day 21: mention each only as a one-line "later" pointer), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 7: roles + ownership (403), helmet, CORS, login rate limit.**
Context: roles are PROVIDER, NGO, ADMIN. Sign-up allows only PROVIDER/NGO; ADMIN is set by a server script `npm run make-admin -- <email>`. `restrictTo(...roles)` middleware runs after `protect`: wrong role → 403. POST listing = PROVIDER; claim = NGO; edit = PROVIDER and only the owner; cancel = owner, or ADMIN for any listing. Ownership is checked inside the atomic `findOneAndUpdate({ _id, provider: user._id, status: AVAILABLE })`; if nothing matches, one extra read picks the error: 404 not found, 403 not yours, 409 wrong status. `helmet()` adds security headers and removes X-Powered-By. `cors({ origin: 'http://localhost:5173', credentials: true })` lets only our future React app call the API with cookies. `express.json({ limit: '10kb' })` → 413 for big bodies. `express-rate-limit` on POST /login: 5 failed logins per IP per 15 minutes → 429; successful logins don't count; counters are in memory. 117 tests pass.

Breaks: (1) remove `restrictTo(NGO)` from the claim route, (2) remove `provider: user._id` from the edit filter: only one test fails, why? (3) CORS `origin: '*'`: which test fails, why not allowed with credentials? (4) `skipSuccessfulRequests: false`: what happens to 200 students on one college Wi-Fi IP?
Interview questions: (1) 401 vs 403 with examples from my project. (2) How do you stop one provider editing another's listing, what is IDOR? (3) Why is the role check a middleware but ownership in the service? (4) What is CORS, does it protect the API from attackers? (5) How does the login rate limiter work, what breaks with 3 servers?
