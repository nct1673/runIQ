# Feature map

Used by `/verify` (`~/.claude/skills/verify`). Each entry: how a user reaches it, and how to prove it works.
Login is required for everything except `/login`; the password comes from `.env` and must never be printed or committed.
Backend routes are under `/api/*`; unauthenticated calls must return 401.

| Feature | Reach it | Prove it works |
|---|---|---|
| Health | `GET /health` on the backend | 200 JSON; covered by `backend/tests/test_health.py` |
| Login / logout | `/login`, then redirected to `/dashboard` | Wrong password shows an error and stays on `/login`; correct password lands on `/dashboard`; logout returns to `/login`; `/dashboard` while logged out redirects to `/login` |
| Dashboard | `/dashboard` | KPI/summary cards render with numbers (not NaN/empty); weekly-strip and latest-run card visible; no console errors; `/api/analytics/summary` 200 |
| Activities list + detail | `/activities`, click a run | List loads from `/api/activities`; detail shows metrics and splits; `/api/activities/{id}` 200 |
| Garmin sync | Activities page sync button (`POST /api/activities/sync-garmin`) | Returns a sync result without a 5xx; new runs appear. Needs Garmin credentials, so skip if absent and say so |
| Analytics | `/analytics` | Weekly/monthly mileage, pace trend, type split, biomechanics charts render with data; month selector re-fetches |
| Personal records | Dashboard/analytics PR card (`/api/personal-records`, `POST /sync`) | PR card lists distances with times and a VDOT score; sync returns the list |
| Races + planned runs | `/race` | Create a race, it appears; edit (PATCH) and delete work; same for a planned run |
| AI Coach | `/coach` | Create a conversation, send a message, get an assistant reply with an evidence block; delete conversation returns 204. Needs the LLM provider (Ollama or a hosted API with a key); skip and say so if unreachable |
| Profile | `/profile` | Max HR / body metrics load, edit and save via PATCH `/api/profile/me`, persists after reload; change-password rejects a wrong current password; AI model card saves provider/model/key (`PUT /api/profile/llm`), and never returns the key |
| Video / running-form analysis | `/video-analysis` | Upload a short clip, status becomes analyzed, charts and key frames render; delete removes it. Backend pipeline covered by `backend/tests/test_pose_pipeline.py` |

## Known issues found by /verify
- **Logout does not revoke the session (2026-11-17):** after `POST /api/auth/logout` (200), the old `session` cookie still returned 200 on `/api/auth/me`. The session is a stateless signed cookie, so a copied cookie stays valid until it expires or `session_version` is bumped. Expected: 401 after logout. Re-check this on every `/verify` run.

## Verification notes
- Start: `docker compose up -d` (see `docker-compose.yml`); frontend on its configured port, API behind it.
- Evidence goes to `.verify/<date>/` (gitignored). Report features actually exercised and which were skipped, with the reason.
