# RePlate: Build Plan (Rev 5, 16 Dec 2026)

> Rev 5 replaces Rev 3 (in git history). Earlier name: AnnaSetu.
> **HARD DEADLINE: backend core finished by Sat 9 Jan 2027.** AI/ML starts Sun 10 Jan.
> Days 26–32 and Day 35 moved OUT of this plan: they become the **AI/ML phase of RePlate from 10 Jan**,
> scheduled by the AI + DSA plan. Depth per topic unchanged.

## Working model (Rev 5, internship running)
| Who / when | Does what |
|---|---|
| Claude | Builds each day's feature in the repo, commits it, writes `days/day-NN.md` sized for 2.5 hrs |
| Poornima, **Mon–Sat 6:00–8:30 PM** | 2.5 hrs **including side notes**: learn via the ChatGPT prompt, run, break → fix, push |
| Sunday | **No new features.** That week's leftovers first, then a short quiz on that week's topics |

- No spill days. Anything unfinished on a day goes to that week's Sunday.
- Each session starts with: where we are in the list below.

## What RePlate will be (resume view)
Surplus-food rescue platform: providers post surplus → nearby NGOs get matched and alerted in real time →
atomic claim → volunteer pickup with OTP → impact analytics. Plus an AI layer: free-text-to-listing (LLM),
surplus prediction (ML service), food-safety assistant (RAG). Dockerized, CI-tested, deployed, load-tested,
cached, with queues and failure drills.

## Day list (Rev 5): 22 working slots, 16 Dec → 9 Jan

Done: Days 1–6 (1 Dec → 15 Dec).

| Date | Day | Topic |
|---|---|---|
| Wed 16 Dec | 7 | Roles (RBAC) + ownership, helmet, CORS, login rate limit |
| Thu 17 Dec | 8 | React frontend: auth + provider dashboard |
| Fri 18 Dec | 9 | NGO feed + claim UI |
| Sat 19 Dec | 10 | **First deploy**: Atlas + Render + Vercel, env/secrets |
| *Sun 20 Dec* | — | *Leftovers + quiz (Days 7–10). Old: Day 4 breaks 1–3 + log, Day 3 break 4, Day 4 break 5* |
| Mon 21 Dec | 11 | Logging (pino), request IDs, README v1 |
| Tue 22 Dec | 12 | GeoJSON + 2dsphere + nearby search |
| Wed 23 Dec | 13 | Match score + ranking |
| Thu 24 Dec | 14 | Indexes: seed 50k, explain() before/after |
| Fri 25 Dec | 15 | Map UI (Leaflet) |
| Sat 26 Dec | 16 | Real-time alerts (Socket.io) |
| *Sun 27 Dec* | — | *Leftovers + quiz (Days 11–16)* |
| Mon 28 Dec | 17 | Volunteer pickup + OTP handover |
| Tue 29 Dec | 18 | Docker + compose |
| Wed 30 Dec | 19 | GitHub Actions CI |
| Thu 31 Dec | 20 | Load test → Redis cache-aside + invalidation |
| Fri 1 Jan | 21 | Redis rate limiting |
| Sat 2 Jan | 22 | BullMQ notifications: retries + dead-letter |
| *Sun 3 Jan* | — | *Leftovers + quiz (Days 17–22)* |
| Mon 4 Jan | 23 | Idempotency + auto-expiry job |
| Tue 5 Jan | 24 | LLM: free text → structured listing (+ fallback) |
| Wed 6 Jan | 25 | LLM guardrails, cost/latency, timeouts |
| Thu 7 Jan | 33 | System design: 20 cities (design level only) |
| Fri 8 Jan | 34 | README, architecture diagram, demo video, resume bullets |
| Sat 9 Jan | spare | Leftovers of 4–8 Jan + quiz (Days 23–34). If empty: polish. **Backend core DONE** |

- 21 days in 22 slots. The spare sits on the LAST slot because Sun 10 Jan already belongs to AI/ML,
  so it is the only catch-up place for the final week. If a holiday eats an earlier slot, the
  list shifts by one and the spare absorbs it.

### Moved to the AI/ML phase (from 10 Jan, scheduled by the AI + DSA plan)
26 Synthetic surplus dataset · 27 Surplus model vs baseline · 28 FastAPI ML service + Node timeout/fallback ·
29 Urgency: rules vs ML · 30 Failure drills + retries + circuit breaker · 31 Impact analytics (aggregation) ·
32 RAG food-safety assistant · 35 Full mock interview

## Rules that still hold
- No tech without a visible problem first (load test before Redis, slow API before queue, rules before ML).
- AI only where it beats deterministic logic, always with a fallback.
- Microservices/Kafka/Kubernetes: **design level only**. Not built.
- Every day ends with a commit, a STOP POINT, and a PROGRESS.md update.
