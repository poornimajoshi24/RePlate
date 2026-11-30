# RePlate: Vacation Build Plan (Rev 2, 30 Nov 2026)

> Replaces the Oct roadmap (still in git history). Earlier name: AnnaSetu.
> **Goal:** a complete, deployed, resume-standout project in ~6 weeks (1 Dec → ~10 Jan),
> where Poornima can explain **what every part does and why it exists**. Depth level: interview-ready,
> not textbook. If we finish early, we start the next project.

## Working model
| Who | Does what |
|---|---|
| Claude (folder access) | Builds each day's feature in the repo, commits it, writes `days/day-NN.md` |
| Poornima (3:30–6:30 PM) | Pushes, learns via the day's ChatGPT prompt, runs it, breaks it, fixes it, answers recall |
| Sunday | Light day (~1 hr): weekly recap + mock interview on the week |

Daily 3 hrs ≈ 45 min learn → 45 min run + read code → 45 min break/fix → 30 min interview + recall + log → 15 min buffer.

## What RePlate will be (resume view)
Surplus-food rescue platform: providers post surplus → nearby NGOs get matched and alerted in real time →
atomic claim → volunteer pickup with OTP → impact analytics. Plus an AI layer: free-text-to-listing (LLM),
surplus prediction (ML service), food-safety assistant (RAG). Dockerized, CI-tested, deployed, load-tested,
cached, with queues and failure drills.

## Week plan
| Week | Dates | Theme | Days |
|---|---|---|---|
| **W1** | 1–6 Dec | **Core API done right** | D1 layered architecture + central errors · D2 listing lifecycle (update/cancel, status state machine, expiry, filters, pagination) · D3 **atomic claim** (double-claim race) · D4 tests (Jest + Supertest + in-memory Mongo) · D5 auth: users, roles, bcrypt, JWT · D6 Sun recap |
| **W2** | 7–13 Dec | **Auth + UI + first deploy** | D7 refresh tokens, httpOnly cookies, logout · D8 RBAC + ownership, helmet/CORS/login rate limit · D9 React frontend: auth + provider dashboard · D10 NGO feed + claim UI · D11 **deploy** (Atlas + Render + Vercel), env/secrets · D12 logging (pino), request IDs, README v1 · D13 Sun recap |
| **W3** | 14–20 Dec | **Smart matching + maps + real-time** | D14 GeoJSON + 2dsphere + nearby search · D15 deterministic match score + ranking · D16 indexes: seed 50k, `explain()` before/after · D17 map UI (Leaflet) · D18 real-time alerts (Socket.io) · D19 volunteer pickup + OTP handover · D20 Sun recap |
| **W4** | 21–27 Dec | **Production backend** | D21 Docker + compose · D22 GitHub Actions CI · D23 load test → Redis cache-aside + invalidation, kill Redis · D24 Redis rate limiting · D25 BullMQ notifications: retries + dead-letter · D26 idempotency + auto-expiry job · D27 Sun recap |
| **W5** | 28 Dec–3 Jan | **AI layer** | D28 LLM: free text → structured listing (+ validation + fallback) · D29 LLM guardrails, cost/latency, timeouts · D30 synthetic surplus dataset · D31 surplus model vs baseline · D32 FastAPI ML service + Node timeout/fallback · D33 urgency: rules vs ML · D34 Sun recap |
| **W6** | 4–10 Jan | **Hardening + packaging** | D35 failure drills (kill Mongo/Redis/ML/worker), retries + circuit breaker · D36 impact analytics (aggregation) · D37 RAG food-safety assistant · D38 system design: 20 cities (sharding, Kafka, services: design level) · D39 README, architecture diagram, demo video, resume bullets · D40 full mock interview · D41 buffer → **DONE** |

## Rules that still hold
- No tech without a visible problem first (load test before Redis, slow API before queue, rules before ML).
- AI only where it beats deterministic logic, always with a fallback.
- Microservices/Kafka/Kubernetes: **design level only**. Not built.
- Every day ends with a commit, a STOP POINT, and a PROGRESS.md update.
