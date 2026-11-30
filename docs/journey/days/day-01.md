# Day 1 · Tue 1 Dec · Re-entry + layered architecture + central error handling

**Slot:** 3:30–6:30 PM · **External material:** none

## What was built (commit "Day 1: ...")
Your Oct code had routes talking straight to the database and no error handling. It's now split into layers:

```
request → express.json() → router → controller → service → model (MongoDB)
                                         ↘ anything throws → errorHandler → clean JSON error
```

| File | Job |
|---|---|
| `src/app.js` | Builds the app: middleware order matters (json → routes → 404 → error handler) |
| `src/server.js` | Connects to DB first (fail fast), then listens |
| `src/routes/listing.routes.js` | Only maps METHOD + PATH → controller |
| `src/controllers/listing.controller.js` | HTTP layer: read req, call service, send res |
| `src/services/listing.service.js` | Business logic, no req/res. Throws `AppError(…, 404)` |
| `src/models/Listing.js` | Schema rules: foodName required, quantity ≥ 1, unit enum, status lifecycle |
| `src/middlewares/errorHandler.js` | One place that turns every error into the right status code |
| `src/middlewares/notFound.js` | Unknown route → 404 JSON |
| `src/utils/AppError.js` | Error class that carries an HTTP status |

Endpoints: `GET /api/health`, `GET /api/listings`, `GET /api/listings/:id`, `POST /api/listings`

## Task 1: setup (20 min)

**SHELL: in the `RePlate` folder**
```bash
git push origin main
cd backend
cp .env.example .env
npm install
```
Open `backend/.env` and put your real MongoDB Atlas connection string in `MONGODB_URI`.
(Atlas → your cluster → Connect → Drivers. If it says your IP isn't allowed: Network Access → Add current IP.)

```bash
npm run dev
```
Expected output: `MongoDB connected: ...` and `RePlate API listening on http://localhost:5001`

## Task 2: learn (45 min)
Open ChatGPT. Paste the **prompt at the bottom**, and attach these 6 files:
`app.js`, `listing.routes.js`, `listing.controller.js`, `listing.service.js`, `Listing.js`, `errorHandler.js`.

## Task 3: verify (15 min). Run these in a second terminal
```bash
curl localhost:5001/api/health
curl -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"foodName":"Veg biryani","quantity":40,"unit":"plates"}'
curl localhost:5001/api/listings
curl localhost:5001/api/listings/<paste-an-_id-from-above>
curl -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"unit":"tons"}'
curl -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{bad json'
curl localhost:5001/api/listings/abc
curl localhost:5001/api/listings/64b000000000000000000000
curl localhost:5001/api/random
```
Expected status codes: 200 · 201 · 200 · 200 · 400 (3 errors listed) · 400 · 400 · 404 · 404

## Task 4: homework: break → predict → fix (45 min)
Write your prediction BEFORE running each one. Undo after each (`git checkout -- .` resets all changes).
1. **Order:** in `app.js` move `app.use(express.json())` below the routes. POST a valid listing. What status code and message do you get, and why?
2. **3-parameter trap:** in `errorHandler.js` remove `next`. POST `{"unit":"tons"}`. What does the response look like now? Why does Express care how many parameters a function has?
3. **Mass assignment:** in `listing.service.js` change `createListing` to `return Listing.create(data)` (take the whole body). POST with `"status":"PICKED_UP"`. What did a "client" just manage to do? Why is picking fields a security fix?
4. **DB down:** stop the server, put a wrong password in `.env`, start again. What happens, and why is "fail fast" better than starting anyway?

## Task 5: interview + recall (30 min, inside the ChatGPT session)
- Interview Q1: "Walk me through what happens when a request hits your backend."
- Interview Q2: "Why do you separate controllers from services?"
- Interview Q3: "How do you handle errors in your API? What's 400 vs 404 vs 500 in your app?"

Then write 3–5 lines in `docs/LEARNING_LOG.md` **in your own words** and commit:
```bash
git add docs/LEARNING_LOG.md
git commit -m "Day 1 learning log"
git push
```

## STOP POINT
**DAY 1 COMPLETE** when: server runs, all 9 curls match, 4 breaks done with predictions, log committed.
Then tell Claude "Day 1 done" plus your answers to break 1 and 2, and Day 2 gets built.

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Hinglish is fine. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. What problem does it solve in RePlate? What breaks without it?
2. Concept in plain words, then an analogy, then the technical terms.
3. Code walkthrough. Go through the files I attached, file by file: its responsibility, the 2–3 lines that matter most, and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 1 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics, don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 1: the request lifecycle, layered architecture, and central error handling in Express 5.**
Context: in October my routes talked directly to MongoDB and had no error handling. Today the code was refactored into routes → controllers → services → models, with a central error handler, a custom AppError class, a 404 handler, and Mongoose schema validation. I've attached the files.
Must-cover ideas: middleware order and `next()`; why error middleware needs 4 params; Express 5 auto-forwarding errors from async handlers (and what Express 4 needed instead); why the service never touches req/res; 400 vs 404 vs 500 (client fault vs server fault); CastError and ValidationError; mass-assignment protection; fail-fast DB connection; why app.js and server.js are separate (testing).
Breaks: (1) express.json() moved below routes, (2) error handler with 3 params, (3) passing the whole req.body to Listing.create and sending status "PICKED_UP", (4) wrong DB password at startup.
Interview questions: (1) Walk me through what happens when a request hits your backend. (2) Why separate controllers from services? (3) How do you handle errors, and when do you return 400 vs 404 vs 500?
