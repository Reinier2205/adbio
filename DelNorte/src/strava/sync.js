/**
 * Strava Integration - Sync Module
 *
 * Fetches activities from the Strava API, filters them by configured sport
 * type, maps them to `imported_activities` rows, and upserts them into
 * Supabase (merge-duplicates on `(user_id, strava_activity_id)`, Req 2.4).
 *
 * Behaviour guarantees:
 *  - Token refresh check runs BEFORE every activity fetch (Req 3.2, 1.5).
 *  - Initial import covers the last 90 days, capped at 100 activities
 *    (Req 2.1).
 *  - Incremental syncs use `after = last_synced_at - 3600s` (1h overlap
 *    guard; the upsert makes the overlap idempotent, Req 2.4).
 *  - HTTP 429 from Strava stops that user's sync immediately; the error is
 *    logged without token values and `last_synced_at` is left untouched
 *    (Req 3.5, 7.3, 7.6).
 *  - HTTP 5xx / network failures are retried up to 3 attempts total per
 *    sync window, then deferred to the next run (Req 7.4, 8.5).
 *  - An individual activity upsert failure is logged and the rest of the
 *    batch continues (Req 7.5).
 *  - `last_synced_at` is updated ONLY after a run completes without error
 *    (Req 7.6).
 */

import {
  STRAVA_ENDPOINTS,
  IMPORT_WINDOW_DAYS,
  MAX_INITIAL_IMPORT,
  SYNC_PAGE_SIZE,
  SYNC_OVERLAP_SECONDS,
  getEnabledSports,
} from './config.js';
import { mapStravaActivity, filterBySport } from './mapping.js';
import { needsRefresh, refreshAccessToken } from './tokens.js';
import { upsertImportedActivities, updateLastSynced } from './db.js';

/** Max attempts (initial try + retries) for a failed Strava API call (Req 8.5). */
export const MAX_SYNC_ATTEMPTS = 3;

/** Delay before retrying a 5xx / network failure. */
export const RETRY_DELAY_MS = 30 * 1000;

/** Error thrown when Strava responds with 429 (rate limited). */
export class StravaRateLimitError extends Error {
  constructor(athleteId) {
    super(`Strava rate limited (athlete ${athleteId}); sync stopped for this user`);
    this.name = 'StravaRateLimitError';
  }
}

/** Error thrown when the connection was revoked during a refresh. */
export class StravaRevokedError extends Error {
  constructor(athleteId) {
    super(`Strava connection revoked (athlete ${athleteId})`);
    this.name = 'StravaRevokedError';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Injectable retry delay (tests pass 0 to skip the 30s wait). */
const retryDelay = (opts) => (opts && Number.isFinite(opts.retryDelayMs) ? opts.retryDelayMs : RETRY_DELAY_MS);

/**
 * Ensure the connection's access token is usable; refresh when needed.
 * Runs before every activity fetch (Req 3.2). Returns the access token to
 * use, or throws when the connection has been revoked.
 *
 * @param {object} env Worker env
 * @param {object} connection a `strava_connections` row (may be mutated with fresh tokens)
 * @returns {Promise<string>} a valid access token
 */
async function ensureFreshToken(env, connection) {
  if (needsRefresh(connection.token_expires_at, Date.now())) {
    const result = await refreshAccessToken(env, connection);
    if (result.revoked) {
      throw new StravaRevokedError(connection.athlete_id);
    }
    connection.access_token = result.accessToken;
    connection.refresh_token = result.refreshToken;
    connection.token_expires_at = result.expiresAt;
  }
  return connection.access_token;
}

/**
 * Fetch one page of activities from Strava with retry semantics.
 *
 * 429 → abort (StravaRateLimitError). 5xx / network failure → retry after
 * RETRY_DELAY_MS, up to MAX_SYNC_ATTEMPTS attempts total, then defer to the
 * next sync window (Req 3.5, 7.4, 8.5). Any non-2xx, non-429/5xx status is a
 * permanent failure for this call.
 *
 * @returns {Promise<object[]>} parsed activity payloads for the page
 */
async function fetchActivitiesPage(accessToken, athleteId, afterEpoch, page, attemptsLeft = MAX_SYNC_ATTEMPTS, retryDelayMs = RETRY_DELAY_MS) {
  const url = new URL(STRAVA_ENDPOINTS.activities);
  url.searchParams.set('after', String(Math.floor(afterEpoch / 1000)));
  url.searchParams.set('per_page', String(SYNC_PAGE_SIZE));
  url.searchParams.set('page', String(page));

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    // Network failure: retry or defer (Req 7.4). No token values in logs.
    if (attemptsLeft > 1) {
      console.error(`Strava network error (athlete ${athleteId}): ${err.message}; retrying`);
      await sleep(retryDelayMs);
      return fetchActivitiesPage(accessToken, athleteId, afterEpoch, page, attemptsLeft - 1, retryDelayMs);
    }
    throw new Error(`Strava unreachable (athlete ${athleteId}): ${err.message}`);
  }

  if (response.status === 429) {
    // Rate limited: stop this user, log without tokens (Req 3.5, 7.3).
    throw new StravaRateLimitError(athleteId);
  }

  if (response.status >= 500) {
    if (attemptsLeft > 1) {
      console.error(`Strava ${response.status} (athlete ${athleteId}); retrying`);
      await sleep(retryDelayMs);
      return fetchActivitiesPage(accessToken, athleteId, afterEpoch, page, attemptsLeft - 1, retryDelayMs);
    }
    throw new Error(`Strava ${response.status} (athlete ${athleteId}); deferring to next sync window`);
  }

  if (!response.ok) {
    throw new Error(`Strava ${response.status} (athlete ${athleteId})`);
  }

  return response.json();
}

/**
 * Persist a batch of mapped rows with per-activity failure isolation
 * (Req 7.5): the batch is upserted as a whole; if that fails, rows are
 * retried one at a time so a single bad row cannot drop its neighbours.
 *
 * @param {object} env
 * @param {object[]} rows mapped `imported_activities` rows
 * @returns {Promise<number>} number of rows successfully stored
 */
async function persistRows(env, rows) {
  if (rows.length === 0) return 0;

  try {
    await upsertImportedActivities(env, rows);
    return rows.length;
  } catch (err) {
    console.error(`Batch upsert failed (${rows.length} rows): ${err.message}; retrying individually`);
  }

  let stored = 0;
  for (const row of rows) {
    try {
      await upsertImportedActivities(env, [row]);
      stored++;
    } catch (err) {
      // Individual failure: log (no token values) and continue (Req 7.5).
      console.error(`Activity upsert failed (strava id ${row.strava_activity_id}): ${err.message}`);
    }
  }
  return stored;
}

/**
 * Import a batch of Strava activity payloads for a user: filter by
 * configured sports, map to rows, and upsert with per-activity isolation.
 *
 * @param {object} env Worker env
 * @param {object[]} batch raw Strava activity payloads
 * @param {string} userId traveler id
 * @returns {Promise<number>} number of rows stored
 */
export async function importBatch(env, batch, userId) {
  const configured = getEnabledSports(env);
  const admitted = filterBySport(batch, configured);
  const rows = admitted.map((a) => mapStravaActivity(a, userId));
  return persistRows(env, rows);
}

/**
 * Run a full sync for one connected user.
 *
 * Refreshes the token first when needed (Req 3.2), fetches activities since
 * `last_synced_at - 1h` (or the whole 90-day initial window when the user
 * has never synced), upserts them, and updates `last_synced_at` only when
 * the run completes without error (Req 7.6).
 *
 * @param {object} env Worker env
 * @param {object} ctx execution context (unused here; kept for the call shape
 *   used by the fetch/scheduled handlers)
 * @param {object} connection a `strava_connections` row
 * @param {{retryDelayMs?: number}} [opts] injectable retry delay (tests)
 * @returns {Promise<{imported: number, lastSyncedAt: string}>}
 */
export async function syncUser(env, ctx, connection, opts = {}) {
  const userId = connection.user_id;

  // Refresh BEFORE any fetch (Req 3.2, 1.5).
  const accessToken = await ensureFreshToken(env, connection);

  // Determine the `after` epoch: incremental from last success (minus the
  // overlap guard), or the initial 90-day window (Req 2.1, 2.4).
  let afterEpoch;
  let maxActivities;
  if (connection.last_synced_at) {
    afterEpoch = new Date(connection.last_synced_at).getTime() - SYNC_OVERLAP_SECONDS * 1000;
    maxActivities = SYNC_PAGE_SIZE; // one page for incremental runs
  } else {
    afterEpoch = Date.now() - IMPORT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    maxActivities = MAX_INITIAL_IMPORT;
  }
  if (!Number.isFinite(afterEpoch)) afterEpoch = 0;

  let imported = 0;
  let page = 1;
  while (imported < maxActivities) {
    const batch = await fetchActivitiesPage(
      accessToken, connection.athlete_id, afterEpoch, page, MAX_SYNC_ATTEMPTS, retryDelay(opts)
    );
    if (!Array.isArray(batch) || batch.length === 0) break;

    imported += await importBatch(env, batch, userId);

    if (batch.length < SYNC_PAGE_SIZE) break; // last page
    page++;
  }

  // Success only: record the sync timestamp (Req 7.6).
  const lastSyncedAt = new Date().toISOString();
  await updateLastSynced(env, userId, lastSyncedAt);

  return { imported, lastSyncedAt };
}

/**
 * Run the initial import after a fresh OAuth connect (Req 2.1).
 *
 * The connection was just created: `last_synced_at` is NULL, so `syncUser`
 * uses the 90-day / 100-activity window. Tokens are brand new, so no
 * refresh is typically needed; the standard refresh check still runs first
 * (Req 3.2). On error the connection row is left untouched (the next cron
 * run retries); `last_synced_at` remains NULL (Req 7.6).
 *
 * @param {object} env Worker env
 * @param {object} connection the freshly upserted `strava_connections` row
 * @param {{retryDelayMs?: number}} [opts] injectable retry delay (tests)
 * @returns {Promise<{imported: number, lastSyncedAt: string}|null>}
 *   null when the import failed (logged server-side)
 */
export async function runInitialImport(env, connection, opts = {}) {
  try {
    return await syncUser(env, null, connection, opts);
  } catch (err) {
    if (err instanceof StravaRevokedError) {
      console.error(`Initial import aborted, connection revoked (athlete ${connection.athlete_id})`);
    } else {
      console.error(`Initial import failed (athlete ${connection.athlete_id}): ${err.message}`);
    }
    return null;
  }
}
