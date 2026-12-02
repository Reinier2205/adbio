# Design Document: Strava Integration (Phase 2)

## Overview

This design adds read-only Strava integration to Camino Ready (DelNorte). A logged-in user connects their Strava account via OAuth 2.0; the Worker exchanges and stores tokens, performs an initial 90-day import, and keeps activities up to date via a daily cron sync plus a user-triggered "Sync Now". Imported activities live in a new `imported_activities` table and are merged with manual activities everywhere totals are computed. A Camino Readiness Score (0–100) is derived from the combined activity data and shown on the dashboard.

The existing architecture is preserved: a single Cloudflare Worker serves the SPA and a JSON API, and all persistence goes through the Supabase REST API. No new runtime services are introduced.

## Architecture

```mermaid
flowchart TD
    subgraph Browser
        SPA[SPA - public/scripts]
    end
    subgraph Worker["Cloudflare Worker (src)"]
        API[API routes /api/strava/*]
        AUTH[OAuth routes /auth/strava/*]
        CRON[scheduled handler 03:00 UTC]
        LIB[Strava modules - mapping, readiness, sync, state]
    end
    subgraph Supabase
        SC[strava_connections - service key only]
        IA[imported_activities]
        ACT[activities]
        TR[travelers]
    end
    STRAVA[Strava API v3]

    SPA -->|POST /api/strava/connect| API
    API -->|redirect URL| SPA
    SPA -->|redirect to strava.com/oauth/authorize| STRAVA
    STRAVA -->|code| AUTH
    AUTH -->|POST /oauth/token| STRAVA
    AUTH --> SC
    AUTH -->|ctx.waitUntil initial import| STRAVA
    CRON --> LIB
    LIB --> STRAVA
    LIB --> SC
    LIB --> IA
    API --> IA
    API --> ACT
```

Key architectural decisions:

1. **Token storage isolation.** `strava_connections` is written and read by the Worker using a `SUPABASE_SERVICE_KEY` secret (service role). Row Level Security denies all access via the anon key, so tokens are unreachable from the browser and never appear in API responses. `imported_activities`, like all existing tables, is readable via the anon key.
2. **Stateless OAuth state.** The OAuth `state` parameter is a signed, base64url-encoded payload `{userId, exp, nonce}` HMACed with a `STRAVA_STATE_SECRET` Worker secret. No KV or Durable Object is needed; the callback verifies signature and expiry.
3. **Cron via `scheduled` handler.** `wrangler.toml` gains `[triggers] crons = ["0 3 * * *"]` and the Worker export gains a `scheduled(event, env, ctx)` handler. Per-user sync work is isolated in try/catch so one user's failure cannot affect another (Req 3.6).
4. **Merge at the API layer.** `GET /api/activities` (and the new readiness/summary endpoints) return a unified view: manual `activities` rows plus `imported_activities` rows mapped into the same response shape, each tagged with `source`. This satisfies Req 2.6/4.4 without duplicating aggregation logic in the SPA, and existing SPA totals keep working.
5. **Pure logic extracted for testability.** Field mapping, readiness score, activity merge, token-expiry decision, and state signing/verification live in pure modules under `src/strava/` with no `env` dependency, imported by `src/index.js`. This enables property-based testing without deploying.

## Components and Interfaces

### New Worker modules (src/)

- `src/strava/config.js` — constants: Strava endpoints (`https://www.strava.com/oauth/authorize`, `https://www.strava.com/oauth/token`, `https://www.strava.com/api/v3/athlete/activities`), default import window (90 days), max initial import (100 activities), configurable sport types (`WALK`, `HIKE` mandatory; `RUN`, `RIDE`, `GYM`, `OTHER` off by default, enabled via `STRAVA_EXTRA_SPORTS` var).
- `src/strava/state.js` — `signState(payload, secret)` / `verifyState(token, secret)`; HMAC-SHA256 via Web Crypto, 10-minute expiry.
- `src/strava/mapping.js` — `mapStravaActivity(stravaActivity, userId)` returning an `imported_activities` row per the field table in Req 2.3; `toUnifiedActivity(importedRow)` returning the API response shape (`activity_type`, `distance_km`, `duration_min`, `elevation_gain_m`, `activity_date`, `source: 'strava'`, `name`).
- `src/strava/tokens.js` — `needsRefresh(expiresAt, now)` (pure decision, 5-minute clock skew margin); `refreshAccessToken(env, connection)` (calls Strava, persists new tokens).
- `src/strava/sync.js` — `syncUser(env, ctx, connection)` and `importActivities(...)`; fetches `/athlete/activities?after=<lastSyncEpoch>&per_page=100`, filters by sport type, upserts into `imported_activities` with `on_conflict=strava_activity_id` (Req 2.4), updates `last_synced_at` only on success (Req 7.6).
- `src/strava/readiness.js` — `computeReadinessScore(combinedActivities, config)`; pure function, returns `{score, label, breakdown}`.
- `src/strava/merge.js` — `mergeActivities(manual[], imported[])` producing the unified list.

`src/index.js` wires these into the fetch/scheduled handlers.

### HTTP API surface

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /api/strava/connect` | Bearer (name token) | Returns `{ authorizeUrl }` (Req 1.2, 1.8) |
| `GET /auth/strava/callback` | OAuth state | Exchanges code, stores tokens, kicks off initial import via `ctx.waitUntil`, redirects to `/?strava=connected` (Req 1.3, 2.1). Error param → redirect `/?strava=cancelled` (Req 7.1) |
| `GET /api/strava/status` | Bearer | `{ connected, lastSyncedAt, athleteId, message }` — never tokens (Req 4.1, 4.2, 6.1) |
| `POST /api/strava/disconnect` | Bearer | Deletes connection row (Req 1.6, 6.2) |
| `POST /api/strava/sync` | Bearer | Runs `syncUser` inline, returns `{ imported, lastSyncedAt }` within 10s (Req 3.3) |
| `GET /api/readiness` | Bearer | Readiness score for current user (Req 5.4, 5.5) |
| `GET /api/activities` | Bearer/public | Extended: response now includes imported activities with `source` field and a `strava_activity_id` (prefixed `st-`) as `id` (Req 2.6, 4.3) |
| `GET /api/dashboard` | public | Aggregates computed over the unified activity set (Req 4.4) |

### OAuth flow (sequence)

1. User clicks "Connect Strava" on the dashboard → privacy notice modal (exact text from Req 1.8) with explicit "Continue" button.
2. SPA calls `POST /api/strava/connect`; Worker returns `authorizeUrl` = `https://www.strava.com/oauth/authorize?client_id=...&response_type=code&redirect_uri=<origin>/auth/strava/callback&approval_prompt=auto&scope=read,activity:read_all&state=<signed>`.
3. SPA navigates to `authorizeUrl`.
4. Strava redirects to `/auth/strava/callback?code=...&state=...` (or `?error=access_denied`).
5. Worker verifies state, POSTs the code to `/oauth/token`, receives `{access_token, refresh_token, expires_at, athlete:{id}}`.
6. Worker upserts `strava_connections` (access/refresh/expiry/athlete id, `status='active'`, `last_synced_at=NULL`).
7. Worker starts the initial import (last 90 days, ≤100 activities) in `ctx.waitUntil` so the redirect is not delayed, then redirects to `/?strava=connected`.
8. SPA shows the connected state; the background import populates the dashboard on next load/refresh.

### Token refresh strategy

Before every Strava API batch call (initial import, daily sync, Sync Now), `needsRefresh(connection.token_expires_at, Date.now())` is evaluated. If true, `refreshAccessToken` runs first. If the refresh call returns HTTP 400/401 (invalid grant — Strava revoked), the connection is marked `status='revoked'` (Req 1.7, 7.2); the dashboard then shows "Your Strava connection needs to be reconnected." One refresh attempt per sync run, maximum 3 retries of any failed API call per sync window (Req 8.5).

### Cron sync (daily, 03:00 UTC)

`scheduled(event, env, ctx)`:
1. Query all `strava_connections` where `status='active'` (service key).
2. For each, run `syncUser` inside its own try/catch. HTTP 429 from Strava → log, stop that user, continue others (Req 3.5, 7.3). HTTP 5xx / network failure → log, retry once after 30s, then give up silently (Req 7.4). Any failure leaves `last_synced_at` untouched (Req 7.6).
3. Per-user activity fetch uses `after = last_synced_at - 3600` (1h overlap guard); upsert-on-conflict makes overlap idempotent (Req 2.4).
4. Whole run bounded by `Promise.allSettled` per user batch so the run finishes within the 5-minute budget for 4 users (Req 8.3).

### Readiness Score (pure function)

Inputs: unified activities of the current user, plus config targets (Worker vars, defaults in parentheses):
- `READINESS_WEEKLY_TARGET_KM` (40)
- `CAMINO_DAILY_AVG_KM` (25)
- `READINESS_ELEVATION_TARGET_M` (600/month)

Formula (Req 5.4):
- **Distance component (40%)**: `min(weeklyKm / weeklyTarget, 1) * 40` — weekly km = sum of the current calendar week (Monday start, matching existing `getMonday` helper), km from both sources (Req 5.1).
- **Longest walk (30%)**: `min(longestKmAllTime / caminoDailyAvg, 1) * 30` (Req 5.2).
- **Elevation (20%)**: `min(monthlyElevationM / elevationTarget, 1) * 20` (Req 5.3).
- **Consistency (10%)**: `activeDaysLast30 / 20 * 10` (capped at 10) — an active day is any day with ≥1 activity of either source.

Labels: `< 40` "Building base", `40–74` "On track", `≥ 75` "Camino ready" (Req 5.5).

### Frontend (public/scripts)

- `api.js`: new methods — `connectStrava()`, `getStravaStatus()`, `disconnectStrava()`, `syncNow()`, `getReadiness()`.
- `pages/overview.js`: new "Strava" status card (connected: indicator + last-sync timestamp + Sync Now + Disconnect; not connected: connect message + button per Req 4.1/4.2); readiness score card; activity table gains a "Strava" badge for `source==='strava'` rows (Req 4.3), and imported rows are read-only (no edit modal).
- `app.js` / `index.html`: on load, if `?strava=connected|cancelled|error` is present, show a toast ("Connected to Strava" / "Strava connection was cancelled.") and strip the query param.
- Styles: `public/styles` additions for the status card, readiness card, and Strava badge.

## Data Models

### Migration `migrations/002_strava_integration.sql`

```sql
-- Per-user Strava connection. Accessed ONLY via service role key.
CREATE TABLE strava_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES travelers(id) ON DELETE CASCADE,
    athlete_id BIGINT NOT NULL,
    access_token TEXT NOT NULL,
    refresh_token TEXT NOT NULL,
    token_expires_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'revoked')),
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_strava_connections_active ON strava_connections(status) WHERE status = 'active';

-- Strava-sourced activities, separate from manual activities.
CREATE TABLE imported_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES travelers(id) ON DELETE CASCADE,
    strava_activity_id BIGINT NOT NULL,
    activity_name TEXT,
    activity_type TEXT NOT NULL,          -- 'walk' | 'hike' | (optional 'run','cycle','gym','other')
    distance_meters DECIMAL(10,2) NOT NULL CHECK (distance_meters >= 0),
    moving_time_seconds INTEGER NOT NULL CHECK (moving_time_seconds > 0),
    elevation_gain DECIMAL(8,2) DEFAULT 0,
    start_date DATE NOT NULL,
    source TEXT NOT NULL DEFAULT 'strava',
    imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_strava_activity UNIQUE (user_id, strava_activity_id)
);
CREATE INDEX idx_imported_activities_user_date ON imported_activities(user_id, start_date DESC);

ALTER TABLE strava_connections ENABLE ROW LEVEL SECURITY;
-- No policies for anon/authenticated: only the service role (Worker) can touch this table.
-- Deletion of a traveler cascades to tokens and imported activities (Req 6.4).

ALTER TABLE imported_activities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow read access to all imported activities" ON imported_activities
    FOR SELECT USING (true);
-- Writes only via service role.

CREATE TRIGGER update_strava_connections_updated_at BEFORE UPDATE ON strava_connections
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

Notes:
- `activities` gains no new columns; `source` lives in the unified API layer. Manual rows return `source='manual'`, imported rows `source='strava'`.
- Unique `(user_id, strava_activity_id)` implements Req 2.4 at the database level; the upsert uses `Prefer: resolution=merge-duplicates` on that key.
- Unified activity shape (API): `{ id, source, activity_type, activity_date, name, distance_km, duration_min, elevation_gain_m, editable: source === 'manual' }`, where imported rows derive `distance_km = distance_meters / 1000` and `duration_min = round(moving_time_seconds / 60)`.

### Configuration additions

`wrangler.toml`:
```toml
[triggers]
crons = ["0 3 * * *"]

[vars]
STRAVA_REDIRECT_PATH = "/auth/strava/callback"
STRAVA_EXTRA_SPORTS = ""            # e.g. "Run,Ride" — Run/Cycle/Gym/Other disabled by default (Req 2.2)
READINESS_WEEKLY_TARGET_KM = "40"
CAMINO_DAILY_AVG_KM = "25"
READINESS_ELEVATION_TARGET_M = "600"
```

Secrets (`wrangler secret put`, plus `.dev.vars`): `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_STATE_SECRET`, `SUPABASE_SERVICE_KEY` (service role, used only by `src/strava/tokens.js` / `sync.js` / connection handlers; never sent to the browser).

## Error Handling

| Scenario | Behaviour | Req |
|---|---|---|
| OAuth callback `error` param | Redirect `/?strava=cancelled`; toast "Strava connection was cancelled." | 7.1 |
| Code exchange fails (network/5xx) | Redirect `/?strava=error`; toast generic failure; log server-side | 1.3 |
| Invalid/expired OAuth state | 400 response, no token exchange | security |
| Token refresh HTTP 400/401 | Mark `status='revoked'`; dashboard shows "Your Strava connection needs to be reconnected." | 1.7, 7.2 |
| Token refresh network failure | Abort this user's sync, leave `last_synced_at` | 3.2 |
| Strava HTTP 429 | Log, stop user's sync, next cron retries; user's `last_synced_at` unchanged | 3.5, 7.3, 7.6 |
| Strava 5xx / unreachable | Log, retry once after 30s, then defer to next cron; no user-visible error | 7.4 |
| Individual activity upsert fails | Log, continue rest of batch | 7.5 |
| Sync Now failure | Return `{ error }` to SPA, toast "Sync failed — will retry at the next scheduled sync." | 3.3 |
| Supabase service-key call fails | Log; cron continues with remaining users | 3.6 |
| Max retries per sync window | 3 (per user, per sync run) | 8.5 |

Token values are never interpolated into `console.log` / `console.error` calls — error logging uses athlete ID and status codes only (Req 6.1, 8.4).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT applies to this feature because the import pipeline (mapping, filtering, merging), the readiness score, and the OAuth state handling are pure, input-varying functions. External interactions (Strava API, Supabase, cron) are covered by mocked integration tests instead.

### Property 1: Field mapping preserves data

*For any* valid Strava activity payload, `mapStravaActivity` produces a row with `activity_name = name`, `distance_meters = distance`, `moving_time_seconds = moving_time`, `elevation_gain = total_elevation_gain`, `start_date =` date part of `start_date`, `activity_type` = the canonical sport type, `source = 'strava'`, and `imported_at` set; and `toUnifiedActivity` of that row yields `distance_km = distance_meters/1000` and `duration_min = round(moving_time_seconds/60)`.

**Validates: Requirements 2.3, 2.5**

### Property 2: Import is idempotent and bounded

*For any* batch of Strava activities, importing the batch a second time inserts zero new rows (uniqueness on `(user_id, strava_activity_id)`), and an input batch larger than 100 activities within a 90-day window results in at most 100 imported rows, all with `start_date` within the window.

**Validates: Requirements 2.1, 2.4**

### Property 3: Sport filter admits only configured types

*For any* multiset of Strava activities and any configured sport list (always including Walk and Hike), every imported row's `activity_type` is in the configured list, and no Walk or Hike input activity is ever excluded.

**Validates: Requirements 2.2**

### Property 4: Merged activity list is an additive union

*For any* disjoint sets of manual activities and imported activities, the merged list contains exactly the union (length = |manual| + |imported|), every manual row is unchanged with `source='manual'`, every imported row carries `source='strava'`, and rows with overlapping dates from both sources both appear.

**Validates: Requirements 2.6, 2.7, 4.4**

### Property 5: Readiness score is bounded, grounded, and monotone

*For any* combined activity set, the readiness score is a real number in [0, 100], each weighted component is in [0, its weight], the score for the empty activity set is 0, and increasing weekly distance (holding other inputs fixed) never decreases the score.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

### Property 6: Token refresh decision is correct at the margin

*For any* token expiry timestamp E and current time T, `needsRefresh(E, T)` is true if and only if E is within 5 minutes of T or already past; and after a successful refresh the stored expiry is strictly in the future.

**Validates: Requirements 1.5, 3.2**

### Property 7: OAuth state round trip and tamper resistance

*For any* state payload, `verifyState(signState(payload))` returns the payload; and for any single-character modification of the signed token, verification fails; and any payload with a past `exp` fails verification.

**Validates: Requirements 1.2, 1.3**

### Property 8: Failed syncs preserve the last-success timestamp

*For any* connected user, a sync run that throws (429, 5xx, or network error) leaves `last_synced_at` equal to its value before the run; the timestamp changes only after a run that completes without error.

**Validates: Requirements 3.5, 7.3, 7.6**

**Validates: Requirements 3.5, 7.3, 7.6**

## Testing Strategy

**Framework:** Vitest + fast-check (property-based testing library; minimum 100 iterations per property test) run via `npm test` (`vitest --run`). Worker code under test is the pure modules in `src/strava/` (ES modules, importable in Node without Workers runtime). External HTTP is mocked with `fetch` stubs in integration tests.

**Property tests** (each annotated with `Feature: strava-integration, Property N: <text>`, 100+ iterations):

- Property 1: fast-check `stravaActivityRecord` generator (random names incl. unicode, distances, times, dates, sport types) → assert mapping invariants.
- Property 2: batch generator → run `importBatch` against an in-memory fake store twice → assert insert counts.
- Property 3: sport-type lists (random subsets + mandatory) → filter output invariants.
- Property 4: `mergeActivities` with arbitrary manual/imported arrays → union invariants.
- Property 5: random activity sets → bounds, empty-set zero, monotonicity (compare score of set vs. set+one walk this week).
- Property 6: fast-check timestamps → needsRefresh truth table.
- Property 7: fast-check payloads → sign/verify round trip, bit-flip failures (mutation via char replacement), expired-state failure.
- Property 8: `syncUser` with mocked fetch throwing → fake store's `last_synced_at` unchanged; mocked success → updated.

**Unit / example tests:**

- Readiness label boundaries: 0, 39.9/40, 74.9/75 (Building base / On track / Camino ready).
- Authorize URL construction: scopes `read,activity:read_all`, response_type, redirect_uri, state present.
- OAuth callback error param → redirect `/?strava=cancelled`.
- Disconnect: connection row deleted, imported activities retained.
- Status endpoint response schema contains `connected`, `lastSyncedAt`, `athleteId` and no `access_token`/`refresh_token` keys (Req 6.1).
- Privacy notice exact text rendered before navigation (Req 1.8).

**Mocked integration tests:**

- Full connect flow: `POST /api/strava/connect` → signed state; mocked `/oauth/token` exchange; `strava_connections` row created; initial import of mocked activities.
- Cron: 2–3 users, one throwing 429 / one throwing exception → remaining users synced (Req 3.5, 3.6, 7.5).
- Refresh-before-fetch ordering (mock asserts token endpoint called before activities endpoint when expired) (Req 3.2).
- Revoked token (mock 400 on refresh) → `status='revoked'` (Req 1.7, 7.2).
- 5xx retry-once-then-defer behaviour (Req 7.4, 8.5: max 3 attempts).

**Smoke checks (manual/deploy):** `wrangler.toml` cron triggers present; secrets set (`STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_STATE_SECRET`, `SUPABASE_SERVICE_KEY`); migration `002` applied.

**Not automated here:** end-to-end real-Strava OAuth round trip and the 8.x timing budgets (verified during a manual test against the deployed worker).
