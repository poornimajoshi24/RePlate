# Day 3 · Thu 3 Dec · Atomic claim: two NGOs, one listing (race conditions)

**Slot:** 3:30–6:30 PM · **External material:** none

## What was built (commit "Day 3: ...")
An NGO can now **claim** a listing. The hard part is not the endpoint, it's this situation:
10 NGOs see the same 40 plates of biryani and all press "Claim" in the same second.
Exactly **one** must win. Everyone else must hear "sorry, taken" (409).

```
The race (read → check → write, the WRONG way)
  NGO A: read  → AVAILABLE ✓
  NGO B: read  → AVAILABLE ✓        (A hasn't written yet)
  NGO A: write → CLAIMED by A  → 200
  NGO B: write → CLAIMED by B  → 200   (silently overwrites A!)
  Result: two vans drive out, one finds nothing.

The fix (check INSIDE the write, ONE database operation)
  findOneAndUpdate({ _id, status: AVAILABLE }, { $set: { status: CLAIMED, claimedBy } })
  1st request: matches → CLAIMED → 200
  other 9:     status is no longer AVAILABLE → no match → null → 409
```

| File | What changed and why |
|---|---|
| `src/domain/listingStatus.js` | New `statusesThatCanMoveTo(to)`: the state-machine table read backwards (`CLAIMED` ← `[AVAILABLE]`). The DB filter is built from it, so the rules live in one place only. |
| `src/models/Listing.js` | New `claimedBy` (a name for now, the NGO's user id after Day 5 auth) and `claimedAt`. Not in create/edit, so a client can't set them directly. |
| `src/services/listing.service.js` | New `changeStatusAtomically()`: one conditional `findOneAndUpdate`; if nothing matched, a second read decides **404 vs 409** (only for the error message). `claimListing()` uses it. **`cancelListing()` now uses it too** (Day 2's read-then-save had the same race). |
| `src/controllers` + `src/routes` | `PATCH /api/listings/:id/claim` with body `{ "claimedBy": "Robin Hood Army" }` |
| `scripts/race-claim.js` (**new**) + `npm run race` | Creates a listing and fires N claims at the **same moment**, then checks that exactly one won. |

Key decisions (interview material):
- **Atomic conditional update** instead of read-then-write. MongoDB guarantees a single-document update is atomic, so "check status + change status" can't be split by another request.
- **No lock, no transaction.** Those are for when several documents must change together. One document = one atomic update is enough (and faster).
- **409 for losers**, not 400: their request was valid, it just lost to the current state.
- **The second `findById` decides nothing.** It only picks the error message. The decision was already made by the atomic update.
- **Cancel became atomic too.** Before: cancel reads "AVAILABLE", an NGO claims, cancel saves "CANCELLED" → the NGO's claim vanishes without anyone noticing.

Claude checked all this against a fake in-memory DB (10 parallel claims → 1 × 200, 9 × 409; and the broken version from Task C → 10 × 200). **Your run on real Atlas is the real test.**

## Task A: run and verify (45 min)

**Where:** Terminal, inside your `RePlate` folder on your laptop.

1. Push yesterday's and today's commits:
```bash
git push origin main
```
2. Start the server:
```bash
cd backend
npm run dev
```
3. Second terminal tab, also in `RePlate/backend`. Run the race:
```bash
npm run race
npm run race -- 30
```
Expected: `200 responses: 1`, the rest 409 with `Cannot claim: this listing is CLAIMED`, and `✅ SAFE`.

4. Edge cases. Change `expiresAt` to a few hours from now (today is 3 Dec):
```bash
ID=$(curl -s -X POST localhost:5001/api/listings -H "Content-Type: application/json" -d '{"foodName":"Paneer rice","quantity":15,"unit":"plates","expiresAt":"2026-12-03T23:00:00+05:30"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data._id')
echo $ID
# 1. claim with no name (400)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/claim -H "Content-Type: application/json" -d '{}'
# 2. claim properly (200: status CLAIMED, claimedBy, claimedAt)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/claim -H "Content-Type: application/json" -d '{"claimedBy":"Robin Hood Army"}'
# 3. second NGO tries (409)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/claim -H "Content-Type: application/json" -d '{"claimedBy":"Feeding India"}'
# 4. provider tries to edit after claim (409)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID -H "Content-Type: application/json" -d '{"quantity":3}'
# 5. sneak claimedBy in through edit (400: not an editable field)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID -H "Content-Type: application/json" -d '{"claimedBy":"Hacker"}'
# 6. provider cancels a CLAIMED listing (200), then cancel again (409), then claim (409)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/cancel
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/cancel
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/$ID/claim -H "Content-Type: application/json" -d '{"claimedBy":"X"}'
# 7. unknown id (404) and broken id (400)
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/64b000000000000000000000/claim -H "Content-Type: application/json" -d '{"claimedBy":"X"}'
curl -s -w "  → %{http_code}\n" -X PATCH localhost:5001/api/listings/abc/claim -H "Content-Type: application/json" -d '{"claimedBy":"X"}'
```
Expected: 400 · 200 · 409 · 409 · 400 · 200 · 409 · 409 · 404 · 400

## Task B: learn with ChatGPT (45 min)
**Where:** chatgpt.com, **new chat**. Attach from `RePlate/backend/`:
`src/services/listing.service.js`, `src/domain/listingStatus.js`, `src/models/Listing.js`, `scripts/race-claim.js`.
Paste the prompt at the bottom. Do Task C when ChatGPT reaches section 4.

## Task C: homework: break → predict → fix (45 min)
Write your prediction BEFORE running. Server must be running (`npm run dev` restarts by itself when you save). Undo after each: `git checkout -- .`

1. **Bring the race back.** In `listing.service.js`, replace the whole `claimListing` function with this read → check → write version:
```js
export async function claimListing(id, body = {}) {
  const listing = await getListingById(id); // 1. READ
  if (!canTransition(listing.status, STATUS.CLAIMED)) {
    throw new AppError(`Cannot claim: this listing is ${listing.status}`, 409); // 2. CHECK
  }
  await new Promise((resolve) => setTimeout(resolve, 200)); // pretend the server is busy for 0.2 s
  listing.status = STATUS.CLAIMED; // 3. WRITE
  listing.claimedBy = body.claimedBy;
  listing.claimedAt = new Date();
  return listing.save({ validateModifiedOnly: true });
}
```
Run `npm run race`. How many NGOs "won"? Whose name is in the DB, and why that one? Then delete the `setTimeout` line and run it 3 times. Does the bug still show up? Why is "it usually works" the worst kind of bug?
2. **Forget the condition.** Undo, then in `changeStatusAtomically` change the filter to just `{ _id: id }`. Run `npm run race`, then claim a CANCELLED listing. What went wrong, and which single line was doing all the protection?
3. **Lose `new: true`.** Undo, then delete `new: true,` in `changeStatusAtomically`. Claim a fresh listing. The response says `AVAILABLE`, so is it actually claimed? Check with `GET /api/listings/$ID`. Why is a wrong response just as bad as a wrong write for the NGO's app?
4. **Think (no code):** NGO A wins the claim, but its Wi-Fi drops before the 200 response arrives. The app retries and gets **409 "already CLAIMED"**, even though A is the owner. What should the server do? (Hint: the word is *idempotency*. It comes on Day 26, just think about it today.)

## Task D: interview + recall (30 min, in the ChatGPT chat) + commit
- Q1: "Two NGOs claim the same food at the same moment. What happens in your system, and how do you guarantee only one wins?"
- Q2: "What is a race condition? What is check-then-act? Where else in RePlate could one happen?"
- Q3: "Why didn't you use a lock or a transaction?"
- Q4: "When the update returns null, how do you decide between 404 and 409? Isn't that second read racy too?"

Then write 3–5 lines **in your own words** at the end of `docs/LEARNING_LOG.md` and commit (Part C in chat).

## STOP POINT
**DAY 3 COMPLETE** when: race shows `✅ SAFE` on Atlas, 10 curls match, break 1 showed many winners, 4 breaks done with predictions, log committed and pushed.
Then tell Claude "Day 3 done" + your answer to break 4. Day 4 = **tests** (Jest + Supertest + in-memory Mongo), and the race becomes an automatic test.

---

## ChatGPT prompt: copy everything below this line

You are my senior backend engineer mentor. I'm Poornima, a B.Tech IT student. I'm building **RePlate**, a surplus-food rescue platform (providers post surplus food, nearby NGOs get matched and claim it, volunteers pick it up). Stack: Node.js + Express 5 + MongoDB/Mongoose, later React, Redis, BullMQ, Docker, FastAPI ML service, LLM features.

An AI coding agent writes the code. MY job is to understand WHAT each part does and WHY it exists, run it, break it, fix it, and explain it in a placement interview. I know JS/React and basic Express. Day 1: layered architecture (routes → controllers → services → models), central error handling, AppError, 400/404/500. Day 2: listing state machine (AVAILABLE → CLAIMED → PICKED_UP, CANCELLED, EXPIRED) with 409 for illegal moves, expiresAt + lazy expiry, PATCH edit with an atomic `findOneAndUpdate`, soft-delete cancel, filters and offset pagination. Don't teach JS basics. Go for interview-level understanding, not textbook depth. Explain in English, friendly, from the basics. Be concise.

Teach today's topic in this order, ONE section per message, and wait for my reply before moving on:
1. Objective + why this exists. What problem does it solve in RePlate? What breaks without it (in real-world terms: vans, food, NGOs)?
2. Concept in plain words, then an analogy (e.g. the last movie seat booked from two phones), then the technical terms.
3. Code walkthrough. Go through the files I attached: `changeStatusAtomically`, `claimListing`, `cancelListing`, `statusesThatCanMoveTo`, the new model fields, and `race-claim.js` (why `Promise.all` makes the requests hit the server together). The 2–3 lines that matter most and why. Then ask me 2 questions.
4. Break → fix. Give me the breaks below one at a time. Make me PREDICT before I run it, then explain what happened.
5. Interview mode. Ask the interview questions below. If my answer is weak, point out exactly where my reasoning went wrong, ask a smaller question, let me retry, then show a natural model answer + one follow-up.
6. Recall: 5 quick reasoning questions.
7. STOP: say "DAY 3 COMPLETE" and give me a 5-line summary for my learning log.

Rules: don't jump ahead to future topics (tests are tomorrow; auth, Redis, queues, idempotency keys are later; mention them only as one-line "later" pointers), don't dump everything at once, never just hand me answers when I'm wrong.

**TODAY = Day 3: race conditions and the atomic claim.**
Context: new endpoint `PATCH /api/listings/:id/claim` with body `{ claimedBy }`. It calls `changeStatusAtomically(id, CLAIMED, ...)`, which runs ONE `findOneAndUpdate({ _id, status: { $in: statusesThatCanMoveTo(CLAIMED) } }, { $set: { status, claimedBy, claimedAt } }, { new: true, runValidators: true })`. If it returns null, a second `findById` only decides the error: 404 if missing, 409 "Cannot claim: this listing is X" otherwise. Cancel was changed from read → check → save to the same atomic helper. `npm run race` fires N claims in parallel and checks exactly one 200.
Must-cover ideas: what a race condition is; check-then-act / read-modify-write; why "it works on my laptop" hides races (timing, latency, more servers); Node is single-threaded but still has races (every `await` is a gap where other requests run, and with 2+ server instances there's no shared memory at all); single-document atomicity in MongoDB; conditional update = "compare-and-set"; why no lock or transaction is needed for one document (and when you WOULD need a transaction: changing several documents together, e.g. claim + decrement an NGO's capacity); optimistic vs pessimistic concurrency (Mongoose `__v` / `optimisticConcurrency` as the optimistic alternative, just the idea); 409 for the losers; why the second read is safe (it decides nothing); `new: true` (returning the after-version); why cancel had the same bug; lost update problem; one-line pointer to idempotency for retries.
Breaks: (1) replace claim with read → check → 200 ms delay → save and run the race (then without the delay), (2) remove the status condition from the filter, (3) remove `new: true`, (4) think: the winner's response is lost and it retries, gets 409; what should happen?
Interview questions: (1) Two NGOs claim the same food at once: what happens and how do you guarantee one winner? (2) What is a race condition / check-then-act, and where else in RePlate could one happen? (3) Why no lock or transaction? (4) When the update returns null, how do you choose 404 vs 409, and isn't that second read racy?
