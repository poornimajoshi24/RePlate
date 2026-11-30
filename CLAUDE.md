# CLAUDE.md: rules for Claude in this repo

RePlate (earlier name: AnnaSetu) is a surplus-food rescue platform built as a **learning + resume project**.
The owner must be able to explain every part (what + why) in an interview.

1. Build only what the day's plan asks for (`docs/journey/ROADMAP.md`). No surprise libraries.
2. Simple, readable code. Short comments only where the *why* isn't obvious.
3. No technology before its problem is visible (load test before Redis, slow API before queue, rules before ML).
4. Every day: one clean commit + `docs/journey/days/day-NN.md` (what was built, setup, verify, breaks, interview Qs, ChatGPT prompt) + PROGRESS.md update.
5. Never run destructive commands (deleting data, force-push, dropping DBs) without asking.
6. Dev machine is macOS; API runs on port 5001.
