# RePlate: Build Plan (Rev 3, 14 Dec 2026)

> Rev 3 replaces Rev 2 (both in git history). Earlier name: AnnaSetu.
> **Goal:** core plan + deployment done by **30 Jan 2027** (buffer to **5 Feb**),
> where Poornima can explain **what every part does and why it exists**. Depth level: interview-ready,
> not textbook. If we finish early, we start the next project.

## Working model (Rev 3)
| Who / when | Does what |
|---|---|
| Claude (folder access) | Builds each day's feature in the repo, commits it, writes `days/day-NN.md` |
| Poornima, Mon–Sat 3:30–6:30 PM | 3 hrs **including her side notes**: learns via the day's ChatGPT prompt, runs, breaks, fixes, answers recall, pushes |
| Sunday | **Catch-up only** (finish anything left from the week). No new day, no recap |

Each session starts with: where we are in the day list below.

## What RePlate will be (resume view)
Surplus-food rescue platform: providers post surplus → nearby NGOs get matched and alerted in real time →
atomic claim → volunteer pickup with OTP → impact analytics. Plus an AI layer: free-text-to-listing (LLM),
surplus prediction (ML service), food-safety assistant (RAG). Dockerized, CI-tested, deployed, load-tested,
cached, with queues and failure drills.

## Day list (Rev 3)

Done: Day 1 (1 Dec), Day 2 (2 Dec), Day 3 (3 Dec), Day 4 (7 Dec).

| Day | Planned date | Topic |
|---|---|---|
| 5 | Mon 14 Dec | Auth: users, roles, bcrypt, JWT (+ commit Day 4 leftovers) |
| 6 | Tue 15 Dec | Refresh tokens, httpOnly cookies, logout |
| 7 | Wed 16 Dec | RBAC + ownership, helmet, CORS, login rate limit |
| 8 | Thu 17 Dec | React frontend: auth + provider dashboard |
| 9 | Fri 18 Dec | NGO feed + claim UI |
| 10 | Sat 19 Dec | **First deploy**: Atlas + Render + Vercel, env/secrets |
| 11 | Mon 21 Dec | Logging (pino), request IDs, README v1 |
| 12 | Tue 22 Dec | GeoJSON + 2dsphere + nearby search |
| 13 | Wed 23 Dec | Match score + ranking |
| 14 | Thu 24 Dec | Indexes: seed 50k, explain() before/after |
| 15 | Fri 25 Dec | Map UI (Leaflet) |
| 16 | Sat 26 Dec | Real-time alerts (Socket.io) |
| 17 | Mon 28 Dec | Volunteer pickup + OTP handover |
| 18 | Tue 29 Dec | Docker + compose |
| 19 | Wed 30 Dec | GitHub Actions CI |
| 20 | Thu 31 Dec | Load test → Redis cache-aside + invalidation |
| 21 | Fri 1 Jan | Redis rate limiting |
| 22 | Sat 2 Jan | BullMQ notifications: retries + dead-letter |
| 23 | Mon 4 Jan | Idempotency + auto-expiry job |
| 24 | Tue 5 Jan | LLM: free text → structured listing (+ fallback) |
| 25 | Wed 6 Jan | LLM guardrails, cost/latency, timeouts |
| 26 | Thu 7 Jan | Synthetic surplus dataset |
| 27 | Fri 8 Jan | Surplus model vs baseline |
| 28 | Sat 9 Jan | FastAPI ML service + Node timeout/fallback |
| 29 | Mon 11 Jan | Urgency: rules vs ML |
| 30 | Tue 12 Jan | Failure drills + retries + circuit breaker |
| 31 | Wed 13 Jan | Impact analytics (aggregation) |
| 32 | Thu 14 Jan | RAG food-safety assistant |
| 33 | Fri 15 Jan | System design: 20 cities (design level only) |
| 34 | Sat 16 Jan | README, architecture diagram, demo video, resume bullets |
| 35 | Mon 18 Jan | Full mock interview → **DONE** |

- At one day per slot: finish **Mon 18 Jan**. 19–30 Jan (10 slots) is slack for slips, holidays and heavy days; 31 Jan–5 Feb is the hard buffer.
- If a day spills over, it moves to Sunday catch-up first, then into the slack. Dates above shift; the order does not.

## Rules that still hold
- No tech without a visible problem first (load test before Redis, slow API before queue, rules before ML).
- AI only where it beats deterministic logic, always with a fallback.
- Microservices/Kafka/Kubernetes: **design level only**. Not built.
- Every day ends with a commit, a STOP POINT, and a PROGRESS.md update.
