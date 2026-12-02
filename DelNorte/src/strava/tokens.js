/**
 * Strava Integration - Token Management
 *
 * `needsRefresh` is a pure decision function (Property 6). `refreshAccessToken`
 * performs the network refresh against the Strava token endpoint and persists
 * the new tokens to Supabase via the service role key; a 400/401 response
 * marks the connection `revoked` (Req 1.7, 7.2).
 */

import { STRAVA_ENDPOINTS } from './config.js';
import { patchConnectionByUser } from './db.js';

/**
 * Clock-skew safety margin for the refresh decision.
 * A token is considered stale when it expires within this margin of "now",
 * so refresh happens comfortably before Strava rejects it.
 */
export const REFRESH_MARGIN_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Decide whether the access token needs a refresh (Req 1.5, 3.2).
 *
 * @param {number|string} expiresAt token expiry as epoch ms (or ISO/parsable value)
 * @param {number} now current epoch ms (injectable for tests)
 * @returns {boolean} true if the token is expired or expiring within the margin
 */
export function needsRefresh(expiresAt, now = Date.now()) {
  const exp = new Date(expiresAt).getTime();
  if (!Number.isFinite(exp)) return true;
  return now >= exp - REFRESH_MARGIN_MS;
}

/**
 * Refresh the stored access token for a connection (Req 1.5, 3.2, 7.2).
 *
 * On success the new access/refresh tokens and expiry are persisted and the
 * returned object carries them. On an HTTP 400/401 from Strava (invalid
 * grant — token revoked by the user) the connection is marked
 * `status='revoked'` and `{ revoked: true }` is returned. Network failures
 * throw, leaving `last_synced_at` untouched (Req 3.2).
 *
 * @param {object} env Worker env (STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, SUPABASE_*)
 * @param {object} connection a `strava_connections` row (needs user_id, refresh_token, athlete_id)
 * @returns {Promise<{revoked?:boolean, accessToken: string, refreshToken: string, expiresAt: string}>}
 */
export async function refreshAccessToken(env, connection) {
  let response;
  try {
    response = await fetch(STRAVA_ENDPOINTS.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: env.STRAVA_CLIENT_ID,
        client_secret: env.STRAVA_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: connection.refresh_token,
      }),
    });
  } catch (err) {
    // Network failure: abort this user's sync, last_synced_at untouched (Req 3.2).
    throw new Error(`Strava token refresh network failure (athlete ${connection.athlete_id}): ${err.message}`);
  }

  if (response.status === 400 || response.status === 401) {
    // Invalid grant: Strava revoked the token. Mark the connection revoked (Req 1.7, 7.2).
    await patchConnectionByUser(env, connection.user_id, { status: 'revoked' });
    return { revoked: true, accessToken: null, refreshToken: null, expiresAt: null };
  }

  if (!response.ok) {
    throw new Error(`Strava token refresh failed (athlete ${connection.athlete_id}): HTTP ${response.status}`);
  }

  const data = await response.json();

  await patchConnectionByUser(env, connection.user_id, {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_expires_at: new Date(data.expires_at * 1000).toISOString(),
    status: 'active',
  });

  return {
    revoked: false,
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(data.expires_at * 1000).toISOString(),
  };
}
