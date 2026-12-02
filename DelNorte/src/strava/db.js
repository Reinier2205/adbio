/**
 * Strava Integration - Supabase Service-Role Database Helper
 *
 * All reads/writes to `strava_connections` (and writes to
 * `imported_activities`) go through this module using the
 * `SUPABASE_SERVICE_KEY` Worker secret. The anon key can never reach these
 * tables: `strava_connections` has RLS enabled with no anon policies, and
 * `imported_activities` is read-only for the anon key (Req 6.1, 8.4).
 *
 * Token values are never interpolated into error messages or logs; failures
 * are reported with HTTP status and response body only (Req 8.4).
 */

/**
 * Perform a Supabase REST request using the service role key.
 * Mirrors `supabaseRequest` in `src/index.js` but authenticates with
 * `env.SUPABASE_SERVICE_KEY`.
 *
 * @param {object} env Worker env (SUPABASE_URL, SUPABASE_SERVICE_KEY)
 * @param {string} endpoint REST path + query string (no leading slash after v1)
 * @param {object} [options] fetch options (method, body, extra headers)
 * @returns {Promise<object|null>} parsed JSON response
 */
export async function serviceRequest(env, endpoint, options = {}) {
  if (!env.SUPABASE_SERVICE_KEY) {
    throw new Error('SUPABASE_SERVICE_KEY not configured');
  }

  const url = `${env.SUPABASE_URL}/rest/v1/${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'apikey': env.SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
      ...options.headers,
    },
  });

  const text = await response.text();
  if (!response.ok) {
    // Status + body only; token values are never included (Req 8.4).
    throw new Error(`Supabase service error: ${response.status} ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

/* ------------------------------------------------------------------ */
/* strava_connections (service role only — Req 6.1)                    */
/* ------------------------------------------------------------------ */

/**
 * Fetch the connection row for a user.
 *
 * @returns {Promise<object|null>} raw connection row (contains tokens —
 *   never send to the client; use `redactConnection` for API responses)
 */
export async function getConnectionByUser(env, userId) {
  const rows = await serviceRequest(
    env,
    `strava_connections?user_id=eq.${encodeURIComponent(userId)}&select=*`
  );
  return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * Fetch all connections with the given status (default 'active').
 * Used by the daily cron sync (Req 3.1).
 *
 * @returns {Promise<object[]>}
 */
export async function getConnectionsByStatus(env, status = 'active') {
  return serviceRequest(
    env,
    `strava_connections?status=eq.${encodeURIComponent(status)}&select=*`
  );
}

/**
 * Insert or update the connection row for a user (OAuth callback, Req 1.3/1.4).
 * `user_id` is UNIQUE, so merge-duplicates upserts on it.
 *
 * @param {object} env
 * @param {object} row full connection payload (user_id, athlete_id, tokens,
 *   token_expires_at, status, last_synced_at)
 * @returns {Promise<object[]>} the stored row(s)
 */
export async function upsertConnection(env, row) {
  return serviceRequest(
    env,
    'strava_connections?on_conflict=user_id',
    {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
    }
  );
}

/**
 * Patch fields on the user's connection row (token refresh, status change,
 * last_synced_at updates). Also touches `updated_at`.
 *
 * @param {object} env
 * @param {string} userId traveler id
 * @param {object} patch fields to merge (must not contain user_id)
 * @returns {Promise<object[]>} updated row(s)
 */
export async function patchConnectionByUser(env, userId, patch) {
  const { user_id, ...fields } = patch; // ownership is immutable
  return serviceRequest(
    env,
    `strava_connections?user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ ...fields, updated_at: new Date().toISOString() }),
    }
  );
}

/**
 * Record the last successful sync timestamp (only called after a sync
 * completes without error — Req 3.4, 7.6).
 */
export async function updateLastSynced(env, userId, timestamp = new Date().toISOString()) {
  return patchConnectionByUser(env, userId, { last_synced_at: timestamp });
}

/**
 * Delete the user's connection row entirely — used by Disconnect (Req 1.6, 6.2).
 * Imported activity records are intentionally retained.
 *
 * @returns {Promise<boolean>} true when a row was deleted
 */
export async function deleteConnectionByUser(env, userId) {
  const rows = await serviceRequest(
    env,
    `strava_connections?user_id=eq.${encodeURIComponent(userId)}&select=id`
  );
  if (!rows || rows.length === 0) return false;
  await serviceRequest(
    env,
    `strava_connections?user_id=eq.${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
  return true;
}

/**
 * Strip token fields from a connection row for API responses (Req 6.1).
 * Returns a safe status payload; unknown/absent fields are simply omitted.
 */
export function redactConnection(connection) {
  if (!connection) return null;
  return {
    connected: connection.status === 'active',
    status: connection.status,
    athleteId: connection.athlete_id,
    lastSyncedAt: connection.last_synced_at ?? null,
    message: connection.status === 'revoked'
      ? 'Your Strava connection needs to be reconnected.'
      : null,
  };
}

/* ------------------------------------------------------------------ */
/* imported_activities (writes via service role; anon read-only)       */
/* ------------------------------------------------------------------ */

/**
 * Upsert a batch of imported activity rows (Req 2.4 — duplicate
 * `strava_activity_id` values are merged, never duplicated).
 *
 * @param {object} env
 * @param {object[]} rows mapped rows from `mapStravaActivity` (must carry
 *   `user_id` and `strava_activity_id`)
 * @returns {Promise<object[]>} the stored rows
 */
export async function upsertImportedActivities(env, rows) {
  if (!rows || rows.length === 0) return [];
  return serviceRequest(
    env,
    'imported_activities?on_conflict=user_id,strava_activity_id',
    {
      method: 'POST',
      headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(rows.map((row) => ({ ...row, imported_at: new Date().toISOString() }))),
    }
  );
}

/**
 * Read imported activities (service-role read; the API layer may also read
 * via the anon key — the RLS policy allows SELECT for everyone).
 *
 * @param {object} env
 * @param {{userId?: string, from?: string, to?: string, limit?: number}} filters
 *   `from`/`to` are ISO dates applied to `start_date`
 * @returns {Promise<object[]>}
 */
export async function getImportedActivities(env, { userId, from, to, limit = 200 } = {}) {
  let endpoint = 'imported_activities?select=*&order=start_date.desc';
  if (userId) endpoint += `&user_id=eq.${encodeURIComponent(userId)}`;
  if (from) endpoint += `&start_date=gte.${encodeURIComponent(from)}`;
  if (to) endpoint += `&start_date=lte.${encodeURIComponent(to)}`;
  endpoint += `&limit=${Number.parseInt(limit, 10)}`;
  return serviceRequest(env, endpoint);
}

/**
 * Delete all imported activities for a user (explicit user-requested
 * deletion only — disconnect retains them per Req 6.2; traveler deletion
 * cascades at the database level per Req 6.4).
 */
export async function deleteImportedActivitiesForUser(env, userId) {
  await serviceRequest(
    env,
    `imported_activities?user_id=eq.${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}
