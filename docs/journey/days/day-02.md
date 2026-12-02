# Day 2 · Wed 2 Dec · Listing lifecycle: state machine, expiry, edit/cancel, filters + pagination

**Slot:** 3:30–6:30 PM · **External material:** none

## What was built (commit "Day 2: ...")
On Day 1 a listing could only be created and read. Now it has a **life**: it can be edited, cancelled,
it expires on its own, and the list endpoint can filter and paginate.

```
           claim (Day 3)          pickup (Day 19)
AVAILABLE ───────────────▶ CLAIMED ───────────────▶ PICKED_UP  (final)
   │  ▲                       │
   │  └────── unclaim ────────┘
   ├── cancel ──▶ CANCELLED (final) ◀── cancel ── CLAIMED
   └── time up ──▶ EXPIRED (final)
```

| File | What changed and why |
|---|---|
| `src/domain/listingStatus.js` (**new**) | The state machine: a table of which status may move to which. `assertTransition()` throws **409** for an illegal move. One place for the rules, so no endpoint can invent its own. |
| `src/models/Listing.js` | New required `expiresAt` that must be in the future. Status list now comes from the state-machine file (one source of truth). |
| `src/services/listing.service.js` | `parseListQuery` (validates page/limit/sort/status/unit, caps limit at 50), `getListings` (filters + offset pagination + `Promise.all`), `updateListing` (only AVAILABLE, atomic `findOneAndUpdate`), `cancelListing` (via state machine), `expireOverdueListings` (lazy expiry). |
| `src/controllers/listing.controller.js` | Two new handlers + list response now has a `pagination` block. |
| `src/routes/listing.routes.js` | `PATCH /:id` and `PATCH /:id/cancel`. |

New / changed endpoints:
- `GET /api/listings?status=AVAILABLE&unit=kg&sort=expiringSoon&page=2&limit=5`
  (sort = `newest` default · `oldest` · `expiringSoon`)
- `POST /api/listings` now **needs** `expiresAt`
- `PATCH /api/listings/:id`: edit `foodName / quantity / unit / expiresAt`, only while AVAILABLE
- `PATCH /api/listings/:id/cancel`: provider withdraws the listing

Key decisions (interview material):
- **Cancel instead of DELETE**: we keep the record. Later analytics ("how much food was cancelled?") and audit need history. This is the "soft delete" idea.
- **409 Conflict** is new: the request is valid, but it clashes with the listing's *current state* (e.g. editing a CANCELLED listing).
- **Lazy expiry**: there is no clock running in the background yet. So, before every read or change, one `updateMany` flips overdue AVAILABLE listings to EXPIRED. Simple, but it writes on every read; a background job replaces it on Day 26.
- **Offset pagination** (`skip` + `limit`) with a total count. Fine for now. Cursor pagination is the scale-up answer (follow-up question below).
- **Edit is atomic, cancel is not (yet)**: edit checks "still AVAILABLE?" and writes in ONE query. Cancel reads, checks, then saves: two steps, so in theory something can change in between. That gap is exactly Day 3's topic.

Note: listings you created on Day 1 have no `expiresAt`. They still show up and can be cancelled; they just never expire.

## Task A: run and verify (45 min)

**Where:** Terminal, inside your `RePlate` folder on your laptop.

1. Get today's code onto GitHub first (Claude committed it, but can't push):
```bash
git push origin main
```
2. Start the server:
```bash
cd backend
npm run dev
```
Expected: `MongoDB connected: ...` and `RePlate API listening on http://localhost:5001`

3. Open a **second** terminal tab and run these one by one. Change the date in `expiresAt` to **today, a few hours from now** (format `2026-12-02T21:00:00+05:30`).

```bash
# 1. create (201)
curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"foodName":"Veg biryani","quantity":40,"unit":"plates","expiresAt":"2026-12-02T21:00:00+05:30"}'
# 2. create without expiresAt (400)
curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"foodName":"Dal","quantity":5}'
# 3. create with a past expiresAt (400)
curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"foodName":"Dal","quantity":5,"expiresAt":"2020-01-01"}'
```
Make 6 more quickly (paste all at once):
```bash
for i in 1 2 3 4 5 6; do curl -s -o /dev/null -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d "{\"foodName\":\"Roti $i\",\"quantity\":10,\"unit\":\"kg\",\"expiresAt\":\"2026-12-03T0$i:00:00+05:30\"}"; done
```
Copy the `_id` from command 1 and keep it handy as `ID`:
```bash
ID=paste-the-id-here
# 4. list, page 1 of 3 per page (200, look at "pagination")
curl -s "localhost:5001/api/listings?limit=3"
# 5. page 2
curl -s "localhost:5001/api/listings?limit=3&page=2"
# 6. filter + sort
curl -s "localhost:5001/api/listings?unit=kg&sort=expiringSoon"
# 7. bad query values (all 400)
curl -s "localhost:5001/api/listings?limit=500"
curl -s "localhost:5001/api/listings?page=0"
curl -s "localhost:5001/api/listings?status=GONE"
# 8. edit quantity, and try to sneak in a status (200, status stays AVAILABLE)
curl -s -X PATCH localhost:5001/api/listings/$ID -H "Content-Type: application/json" -d '{"quantity":30,"status":"PICKED_UP"}'
# 9. edit with nothing editable (400)
curl -s -X PATCH localhost:5001/api/listings/$ID -H "Content-Type: application/json" -d '{"status":"PICKED_UP"}'
# 10. cancel (200), cancel again (409), edit after cancel (409)
curl -s -X PATCH localhost:5001/api/listings/$ID/cancel
curl -s -X PATCH localhost:5001/api/listings/$ID/cancel
curl -s -X PATCH localhost:5001/api/listings/$ID -H "Content-Type: application/json" -d '{"quantity":3}'
# 11. cancel a listing that doesn't exist (404) and a broken id (400)
curl -s -X PATCH localhost:5001/api/listings/64b000000000000000000000/cancel
curl -s -X PATCH localhost:5001/api/listings/abc/cancel
```
Expected status codes: 201 · 400 · 400 · 200 · 200 · 200 · 400 ×3 · 200 · 400 · 200 · 409 · 409 · 404 · 400

Tip: add `-w "  → %{http_code}\n"` after `curl -s` to print the status code.

4. **See expiry happen:** create one listing with `expiresAt` **2 minutes from now**. Wait 2 minutes. Then:
```bash
curl -s "localhost:5001/api/listings?status=EXPIRED"
```
It's there, and nobody "ran" anything. Ask yourself: what flipped it?

## Task B: learn with ChatGPT (45 min)

**Where:** chatgpt.com. Start a **new chat**.
1. Attach these 5 files from `RePlate/backend/src/`:
   `domain/listingStatus.js`, `models/Listing.js`, `services/listing.service.js`,
   `controllers/listing.controller.js`, `routes/listing.routes.js`
2. Paste the prompt at the bottom of this file (also given in chat).
3. Go section by section. Do the breaks (Task C) when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (45 min)
Write your prediction BEFORE running each one. Undo after each: `git checkout -- .`
1. **Open the gate:** in `listingStatus.js`, add `STATUS.AVAILABLE` to the `CANCELLED` list. Cancel a listing, then try to edit it. What happens, and what real-world bug did you just allow?
2. **No limit cap:** in `parseListQuery`, change `MAX_LIMIT` to `1000000` and call `?limit=1000000`. It "works". Why is this still a bug on a real system with 5 lakh listings?
3. **Lose `runValidators`:** in `updateListing`, delete `runValidators: true`. PATCH `{"quantity":0}`. What gets saved, and why do update queries skip schema rules by default?
4. **Forget `await` in `Promise.all`:** remove `await` before `Promise.all` in `getListings`. What does the response look like? Then put it back and explain why the two queries run at the same time, not one after another.

## Task D: interview + recall (30 min, inside the ChatGPT chat) + commit
- Q1: "How do you manage the status of a listing? What stops an invalid status change?"
- Q2: "How did you implement pagination? What problems does skip/limit have at scale, and what would you use instead?"
- Q3: "Why do you return 409 here and not 400?"
- Q4: "How do listings expire in your system? What are the trade-offs of your approach?"

Then write 3–5 lines **in your own words** at the end of `docs/LEARNING_LOG.md` and commit (see Part C in chat).

## STOP POINT
**DAY 2 COMPLETE** when: all curls match, expiry seen, 4 breaks done with predictions, log committed and pushed.
Then tell Claude "Day 2 done" plus your answer to break 2. Day 3 = **atomic claim** (two NGOs, one listing).

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express, and yesterday I learned layered architecture (routes → controllers → services → models), central error handling, AppError, 400 vs 404 vs 500. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. What problem does it solve in RePlate? What breaks without it?
2. Concept in plain words, then an analogy, then the technical terms.
3. Code walkthrough. Go through the files I attached, file by file: its responsibility, the 2–3 lines that matter most, and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 2 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (atomic claim/race conditions is tomorrow, background jobs are later), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 2: resource lifecycle as a state machine, expiry, PATCH vs DELETE, query validation, and pagination.**
Context: yesterday a listing could only be created and read. Today: a `listingStatus.js` state machine (AVAILABLE → CLAIMED → PICKED_UP, plus CANCELLED and EXPIRED as final states) with `assertTransition` throwing 409; a required `expiresAt` that must be in the future; `PATCH /:id` to edit (only while AVAILABLE, done with one atomic `findOneAndUpdate` filtered on status, with `runValidators`); `PATCH /:id/cancel` instead of DELETE; lazy expiry (an `updateMany` before reads/writes flips overdue listings to EXPIRED); `GET /` with status/unit filters, whitelisted sort, and offset pagination (skip/limit, max 50, `countDocuments` run in parallel with `Promise.all`, response has page/limit/total/totalPages/hasNextPage). I've attached the files.
Must-cover ideas: what a state machine is and why a transition table beats if/else scattered across endpoints; final states; 409 Conflict vs 400 vs 404; why status is not editable through PATCH /:id (mass assignment again); soft delete vs hard delete; PATCH vs PUT; why update queries need `runValidators`; why `findOneAndUpdate` with a status filter is safer than find-then-save (just the idea, not race conditions in depth); query strings are always strings, so validate and convert them; whitelisting filters and sort fields (and the NoSQL-injection risk of passing req.query directly to MongoDB); why cap `limit`; offset pagination math `(page-1)*limit` and its problems at scale (slow deep skips, items shifting between pages) vs cursor pagination; `Promise.all` for independent queries; lazy expiry trade-offs (writes on every read, no index yet) vs a scheduled job.
Breaks: (1) allow CANCELLED → AVAILABLE in the transition table, (2) raise MAX_LIMIT to 1,000,000, (3) remove `runValidators: true` and PATCH quantity 0, (4) remove `await` before `Promise.all`.
Interview questions: (1) How do you manage a listing's status, and what stops an invalid change? (2) How did you implement pagination, what problems does skip/limit have at scale, and what would you use instead? (3) Why 409 and not 400 here? (4) How do listings expire in your system, and what are the trade-offs?
