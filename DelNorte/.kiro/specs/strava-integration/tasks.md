# Implementation Plan: Strava Integration

## Overview

Add read-only Strava integration to the DelNorte/Camino Ready Cloudflare Worker: OAuth 2.0 connect, token storage in Supabase (service-key isolated), initial 90-day import, daily cron sync at 03:00 UTC, Sync Now, unified activity views, and a Camino Readiness Score. Implementation is plain JavaScript ES modules (no build step) matching the existing codebase, with pure logic extracted into `src/strava/` modules for property-based testing with Vitest + fast-check.

## Tasks

- [x] 1. Set up testing infrastructure and Strava config module
  - [x] 1.1 Add Vitest + fast-check as dev dependencies
    - `npm i -D vitest fast-check`; add `"test": "vitest --run"` script to `package.json`
    - Create `vitest.config.js` if needed for ESM resolution
  - [x] 1.2 Create `src/strava/config.js`
    - Strava OAuth endpoints (`/oauth/authorize`, `/oauth/token`, `/api/v3/athlete/activities`), scopes `read,activity:read_all`
    - Constants: IMPORT_WINDOW_DAYS = 90, MAX_INITIAL_IMPORT = 100, mandatory sports `['Walk','Hike']`, configurable extras from `env.STRAVA_EXTRA_SPORTS` (default none)
    - Sport-type canonical map: Strava `sport_type` → app type (`Walk`→`walk`, `Hike`→`hike`, `Run`→`run`, `Ride`→`cycle`, etc.)
    - _Requirements: 1.2, 2.2_

- [x] 2. Implement pure Strava logic modules
  - [x] 2.1 Implement `src/strava/state.js` (signState/verifyState)
    - HMAC-SHA256 via Web Crypto, base64url payload `{userId, exp, nonce}`, 10-minute expiry, constant-time compare
    - _Requirements: 1.2, 1.3_
  - [ ]* 2.2 Write property tests for OAuth state
    - **Property 7: OAuth state round trip and tamper resistance**
    - **Validates: Requirements 1.2, 1.3**
  - [x] 2.3 Implement `src/strava/mapping.js`
    - `mapStravaActivity(payload, userId)` per Requirements 2.3 field table; `toUnifiedActivity(row)` projecting `distance_km = meters/1000`, `duration_min = round(seconds/60)`, `source: 'strava'`, prefixed id `st-<strava_activity_id>`; `filterBySport(activities, configuredSports)` with Walk/Hike always allowed
    - _Requirements: 2.2, 2.3, 2.5_
  - [ ]* 2.4 Write property tests for mapping and sport filter
    - **Property 1: Field mapping preserves data**
    - **Validates: Requirements 2.3, 2.5**
    - **Property 3: Sport filter admits only configured types**
    - **Validates: Requirements 2.2**
  - [x] 2.5 Implement `src/strava/merge.js` (mergeActivities)
    - Additive union of manual + imported rows into unified shape; manual rows get `source: 'manual'`, `editable: true`; imported `editable: false`
    - _Requirements: 2.6, 2.7, 4.4_
  - [ ]* 2.6 Write property tests for merge
    - **Property 4: Merged activity list is an additive union**
    - **Validates: Requirements 2.6, 2.7, 4.4**
  - [x] 2.7 Implement `src/strava/tokens.js` (needsRefresh + refreshAccessToken)
    - `needsRefresh(expiresAt, now)` with 5-minute margin (pure); `refreshAccessToken(env, conn)` POSTs `/oauth/token` (grant_type=refresh_token) via service-key storage helper, persists new tokens; 400/401 → mark `status='revoked'`
    - _Requirements: 1.4, 1.5, 1.7, 7.2_
  - [ ]* 2.8 Write property tests for refresh decision
    - **Property 6: Token refresh decision is correct at the margin**
    - **Validates: Requirements 1.5, 3.2**

- [x] 3. Implement readiness score
  - [x] 3.1 Implement `src/strava/readiness.js` (computeReadinessScore)
    - Weighted 40/30/20/10 formula per design; weekly km (Monday-start week), longest walk all-time, monthly elevation, active days last 30 (capped at 20); labels <40 / 40–74 / ≥75
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
  - [ ]* 3.2 Write property tests and label boundary unit tests for readiness
    - **Property 5: Readiness score is bounded, grounded, and monotone**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4**
    - Unit: label boundaries at 0, 40, 75
    - _Requirements: 5.5_

- [x] 4. Add database migration
  - [x] 4.1 Create `migrations/002_strava_integration.sql`
    - `strava_connections` (user_id UNIQUE, athlete_id, tokens, expiry, status, last_synced_at) with RLS enabled and NO anon policies (service-role only)
    - `imported_activities` with unique `(user_id, strava_activity_id)`, read-only RLS policy for anon, indexes per design
    - `updated_at` trigger on strava_connections; ON DELETE CASCADE covers Req 6.4
    - _Requirements: 1.4, 2.3, 2.4, 6.1, 6.2, 6.4_
  - [x] 4.2 Create Supabase service-key helper `src/strava/db.js`
    - `serviceRequest(env, endpoint, options)` mirroring existing `supabaseRequest` but using `env.SUPABASE_SERVICE_KEY`; used only for `strava_connections` writes/reads and `imported_activities` writes
    - _Requirements: 6.1, 8.4_

- [x] 5. Implement OAuth endpoints and initial import
  - [x] 5.1 Implement `POST /api/strava/connect` returning authorizeUrl
    - Auth via existing Bearer name token; build URL with client id, redirect_uri `origin + /auth/strava/callback`, scopes, signed state
    - _Requirements: 1.2_
  - [x] 5.2 Implement `GET /auth/strava/callback`
    - Verify state (HMAC + expiry); `error` param → redirect `/?strava=cancelled` (Req 7.1); exchange code via POST `/oauth/token`; upsert `strava_connections`; `ctx.waitUntil(initial import)`; redirect `/?strava=connected`; exchange failure → `/?strava=error`
    - _Requirements: 1.3, 1.4, 2.1, 7.1_
  - [x] 5.3 Implement `src/strava/sync.js` (importBatch, syncUser, runInitialImport)
    - Fetch `/athlete/activities?after=<epoch>&per_page=100` (≤2 pages for initial 100; 1 page for incremental); filter by sport; map; upsert via `Prefer: resolution=merge-duplicates` on `(user_id, strava_activity_id)`; per-activity try/catch (Req 7.5); refresh check before fetch (Req 3.2); update `last_synced_at` only on success; max 3 retries, 429 aborts user (Req 3.5, 7.3, 8.5)
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 3.2, 3.5, 7.5, 7.6, 8.5_
  - [ ]* 5.4 Write property tests for import idempotence and bounds
    - **Property 2: Import is idempotent and bounded**
    - **Validates: Requirements 2.1, 2.4**
    - **Property 8: Failed syncs preserve the last-success timestamp**
    - **Validates: Requirements 3.5, 7.6**
  - [ ]* 5.5 Write mocked integration tests for the connect flow
    - Mocked `/oauth/token` + activities fetch + in-memory store; assert connection row, initial import results, refresh-before-fetch ordering, revoked-token marking
    - _Requirements: 1.3, 1.7, 3.2, 7.2_

- [x] 6. Implement status, disconnect, and Sync Now endpoints
  - [x] 6.1 Implement `GET /api/strava/status`, `POST /api/strava/disconnect`, `POST /api/strava/sync`
    - Status returns `{ connected, lastSyncedAt, athleteId, message }` — no token fields ever; disconnect deletes connection row only; sync runs `syncUser` inline and returns within 10s
    - _Requirements: 1.6, 3.3, 3.4, 4.1, 4.2, 6.1, 6.2, 7.6_
  - [ ]* 6.2 Write unit tests for status response schema and disconnect
    - Assert no `access_token`/`refresh_token` keys in any response; disconnect retains imported activities
    - _Requirements: 6.1, 6.2, 8.4_

- [x] 7. Implement unified activity views and readiness endpoint
  - [x] 7.1 Extend `GET /api/activities` and `GET /api/dashboard` to use merge
    - Query `imported_activities` (anon-readable) alongside `activities`; return merged unified rows with `source` and `editable`; dashboard aggregates (walking_km, counts) computed over the union
    - _Requirements: 2.6, 2.7, 4.4_
  - [x] 7.2 Implement `GET /api/readiness`
    - Load current user's combined activities (last 30 days + current month + all-time longest), call `computeReadinessScore`, return `{ score, label, breakdown }`
    - _Requirements: 5.4, 5.5_
  - [ ]* 7.3 Write integration test for unified activities and dashboard totals
    - Seeded manual + imported rows; merged list length and totals include both sources
    - _Requirements: 2.6, 4.4_

- [x] 8. Implement daily cron sync
  - [x] 8.1 Add `[triggers] crons = ["0 3 * * *"]` to `wrangler.toml` and a `scheduled` handler
    - Query active connections (service key); `Promise.allSettled` per-user `syncUser` in individual try/catch; log 429/5xx without token values; 5xx retry once after 30s
    - _Requirements: 3.1, 3.5, 3.6, 7.3, 7.4, 8.3_
  - [ ]* 8.2 Write mocked integration tests for cron isolation
    - Multi-user run where one user 429s / one throws; other users complete; failing users' `last_synced_at` unchanged
    - _Requirements: 3.5, 3.6, 7.3, 7.6_

- [x] 9. Frontend: Strava status card and OAuth launch
  - [x] 9.1 Add API client methods in `public/scripts/api.js`
    - `connectStrava()`, `getStravaStatus()`, `disconnectStrava()`, `syncNow()`, `getReadiness()`
  - [x] 9.2 Implement Strava status card on the overview page
    - Not connected: message "Connect your Strava account to automatically import walks and hikes." + Connect button (Req 4.2); privacy-notice modal with exact Req 1.8 text and explicit confirm before navigating to authorizeUrl
    - Connected: "Connected to Strava" indicator, "Last synced: [date] [time]", Sync Now button (result toast within 10s), Disconnect link (Req 4.1)
    - Handle `?strava=connected|cancelled|error` toasts and strip query param (Req 7.1)
    - _Requirements: 1.1, 1.2, 1.6, 1.8, 3.3, 3.4, 4.1, 4.2, 7.1, 7.2_

- [x] 10. Frontend: readiness card, activity badges, and styling
  - [x] 10.1 Add Strava badges and read-only rows to the activities table
    - "Strava" badge on `source==='strava'` rows; imported rows not editable (no edit modal) (Req 4.3)
    - _Requirements: 2.7, 4.3_
  - [x] 10.2 Add readiness score card to the overview page
    - Score, plain-language label, component breakdown
    - _Requirements: 5.5_
  - [x] 10.3 Add styles for status card, readiness card, Strava badge in `public/styles`
  - [ ]* 10.4 Write UI unit tests for status card rendering and badge logic
    - Connected and not-connected render states; badge iff imported; exact messages
    - _Requirements: 1.1, 4.1, 4.2, 4.3_

- [x] 11. Update configuration docs and secrets
  - [x] 11.1 Update `.dev.vars.example`, `SETUP.md`, `README.md`
    - New secrets: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_STATE_SECRET`, `SUPABASE_SERVICE_KEY`; new vars: `STRAVA_EXTRA_SPORTS`, `READINESS_WEEKLY_TARGET_KM`, `CAMINO_DAILY_AVG_KM`, `READINESS_ELEVATION_TARGET_M`
    - _Requirements: 2.2, 5.4_

- [x] 12. Checkpoint - Ensure all tests pass
  - Ensure all tests pass (`npm test` → `vitest --run`), ask the user if questions arise.

- [x] 13. Final wiring and end-to-end verification
  - [x] 13.1 Verify all routes are wired in `src/index.js` router (fetch + scheduled), no orphaned modules
    - All new endpoints reachable; cron handler exported; merge used by both dashboard and activities endpoints
    - _Requirements: 2.6, 4.4_
  - [ ]* 13.2 Run full test suite and smoke-check `wrangler deploy --dry-run`
    - All property tests ≥100 iterations; config parses; ask the user if questions arise

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP.
- The implementation language is JavaScript (ES modules), matching the existing Worker and SPA; no build step.
- Testing dependencies (vitest, fast-check) must be installed before property-test tasks run.
- External Strava/Supabase interactions are always mocked in tests; never run property tests against real APIs.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.3", "2.5", "2.7", "3.1", "4.1", "4.2"] },
    { "id": 2, "tasks": ["2.2", "2.4", "2.6", "2.8", "3.2", "5.1", "5.3", "6.1", "7.1", "7.2", "8.1", "9.1"] },
    { "id": 3, "tasks": ["5.2", "5.4", "5.5", "6.2", "7.3", "8.2", "9.2", "10.1", "10.2", "10.3"] },
    { "id": 4, "tasks": ["10.4", "11.1", "13.1"] },
    { "id": 5, "tasks": ["13.2"] }
  ]
}
```
