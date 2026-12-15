# Strava Integration — Attempt Write-up

## What this was

On 2 Dec 2026 we attempted to add read-only Strava integration to Camino Ready (DelNorte), served entirely by the existing Cloudflare Worker. A user would connect their Strava account via OAuth 2.0, the Worker would exchange and store tokens, do an initial 90-day import, and keep activities fresh via a daily cron sync plus a "Sync Now" button. Imported activities lived in a new `imported_activities` table and were merged with manual activities everywhere totals were computed, feeding a new Camino Readiness Score (0–100) on the dashboard.

The work lives on the branch `feature/strava-integration` (commit `6851a42`), which contains the full implementation: ~6,400 lines across 32 files, including a 307-line design spec under `.kiro/specs/strava-integration/`.

## How it was built (all inside the Worker)

- **OAuth 2.0 flow** — `POST /api/strava/connect` returned an `authorizeUrl`; Strava redirected back to `/auth/strava/callback` on the Worker, which exchanged the code, stored tokens, and kicked off the initial import via `ctx.waitUntil` so the redirect wasn't delayed. The OAuth `state` parameter was a signed, HMAC-SHA256 payload — no KV or Durable Object needed.
- **Token security** — Tokens were stored in a new `strava_connections` table, written only with a `SUPABASE_SERVICE_KEY` (service role) secret. RLS denied all anon access, so tokens were never reachable from the browser or present in API responses.
- **Daily cron sync** — `wrangler.toml` gained a `[triggers] crons = ["0 3 * * *"]` trigger and the Worker gained a `scheduled` handler. Each user's sync ran in its own try/catch, with a 1-hour overlap guard and upsert-on-conflict so repeated imports were idempotent.
- **Merge at the API layer** — `GET /api/activities` and `/api/dashboard` returned a unified view of manual + imported activities, each row tagged `source: 'manual' | 'strava'`, with imported rows read-only in the SPA.
- **Readiness score** — A pure function in `src/strava/readiness.js`: 40% weekly distance (40 km target), 30% longest single walk (vs 25 km Camino daily average), 20% monthly elevation (600 m target), 10% consistency (active days last 30).
- **New modules** — `src/strava/{config, state, mapping, tokens, sync, readiness, merge, db}.js`, a `migrations/002_strava_integration.sql` migration, and SPA changes for the Strava status card, readiness card, and activity badges.
- **Testing** — Vitest + fast-check property-based tests (8 properties, 100+ iterations each) for the pure modules, plus mocked integration tests for the OAuth flow and cron.

## What happened to it

The commit was merged to `development` and then **reverted 10 minutes later** (`aaa98ee Revert "Strava Integration"`, 2 Dec 2026 15:37) — the entire implementation was removed from `development`. The revert message gives no reason.

## Where things stand

- `development` / what's deployed: no Strava code (reverted).
- `feature/strava-integration`: the complete implementation, one commit ahead of `development`'s history at merge time.
- The full design spec survives on the branch in `DelNorte/.kiro/specs/strava-integration/design.md`.
- Secrets needed if resurrecting: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_STATE_SECRET`, `SUPABASE_SERVICE_KEY`, plus migration `002` applied to Supabase.

To revisit: `git checkout feature/strava-integration` (or cherry-pick `6851a42` onto the current tip).
