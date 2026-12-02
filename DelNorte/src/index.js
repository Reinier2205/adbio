/**
 * DelNorte Camino Training Tracker
 * Cloudflare Worker Entry Point
 */

import { buildAuthorizeUrl, STRAVA_REDIRECT_PATH, STRAVA_ENDPOINTS, getReadinessConfig } from './strava/config.js';
import { signState, verifyState } from './strava/state.js';
import { mergeActivities } from './strava/merge.js';
import { computeReadinessScore } from './strava/readiness.js';
import {
  getImportedActivities,
  upsertConnection,
  getConnectionByUser,
  getConnectionsByStatus,
  deleteConnectionByUser,
  redactConnection,
} from './strava/db.js';
import { syncUser, runInitialImport, StravaRateLimitError } from './strava/sync.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    
    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // OAuth callback (public route — the signed state token identifies the
    // user; no Bearer auth, Req 1.3)
    if (url.pathname === STRAVA_REDIRECT_PATH) {
      try {
        return await handleStravaCallback(request, env, ctx);
      } catch (error) {
        console.error('Strava callback error:', error);
        return Response.redirect(`${url.origin}/?strava=error`, 302);
      }
    }

    // API Routes
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleAPI(request, env, ctx, corsHeaders);
      } catch (error) {
        console.error('API Error:', error);
        return jsonResponse({ error: error.message }, 500, corsHeaders);
      }
    }

    // Serve static files using new Assets binding
    try {
      if (env.ASSETS) {
        console.log('Serving asset via ASSETS binding:', url.pathname);
        return await env.ASSETS.fetch(request);
      } else {
        console.error('ASSETS binding not available');
        return new Response(getIndexHTML(), {
          status: 200,
          headers: { 'Content-Type': 'text/html' }
        });
      }
    } catch (e) {
      console.error('Asset serving error:', e);
      // Fallback to inline HTML
      return new Response(getIndexHTML(), {
        status: 200,
        headers: { 'Content-Type': 'text/html' }
      });
    }
  },

  /**
   * Daily cron sync — 03:00 UTC (Req 3.1).
   *
   * Queries all active connections and runs one `syncUser` per user with
   * individual try/catch so one user's failure cannot affect another
   * (Req 3.6). Runs are bounded by `Promise.allSettled` so the whole batch
   * finishes within the cron time budget for the expected 4 users
   * (Req 8.3). 429 / 5xx / network failures are logged with athlete id and
   * status only — never token values (Req 3.5, 7.3, 8.4); 5xx retry-once
   * semantics live inside `syncUser`'s fetch layer. Any failure leaves that
   * user's `last_synced_at` untouched (Req 7.6).
   */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runDailySync(env));
  },
};

/**
 * Execute the daily Strava sync over all active connections (Req 3.1, 3.6).
 *
 * @param {object} env Worker env
 * @returns {Promise<void>}
 */
async function runDailySync(env) {
  let connections = [];
  try {
    connections = (await getConnectionsByStatus(env, 'active')) || [];
  } catch (err) {
    // Supabase service-key failure: nothing else can run; log and bail
    // (there are no remaining users to continue with — Req 3.6).
    console.error(`Cron: failed to load active connections: ${err.message}`);
    return;
  }

  // Per-user isolation: each user's sync is an independent promise; a
  // single 429 / 5xx / exception never aborts the batch (Req 3.6, 8.3).
  // 5xx / network retry-once-after-30s is handled inside `syncUser`
  // (src/strava/sync.js, Req 7.4, 8.5).
  const results = await Promise.allSettled(
    connections.map((connection) => syncUser(env, null, connection))
  );

  results.forEach((result, i) => {
    const athleteId = connections[i].athlete_id;
    if (result.status === 'fulfilled') {
      console.log(`Cron: sync OK (athlete ${athleteId}, imported ${result.value.imported})`);
    } else {
      // Logged with athlete id + message only; token values never appear
      // (Req 3.5, 7.3, 8.4). The user's last_synced_at is untouched.
      const reason = result.reason;
      if (reason instanceof StravaRateLimitError) {
        console.error(`Cron: rate limited, sync stopped for athlete ${athleteId}; next cron retries`);
      } else {
        console.error(`Cron: sync failed for athlete ${athleteId}: ${reason && reason.message}`);
      }
    }
  });
}

/**
 * Supabase REST API Helper
 */
async function supabaseRequest(env, endpoint, options = {}) {
  const url = `${env.SUPABASE_URL}/rest/v1/${endpoint}`;
  const headers = {
    'apikey': env.SUPABASE_ANON_KEY,
    'Authorization': `Bearer ${env.SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation',
    ...options.headers
  };

  const response = await fetch(url, {
    ...options,
    headers
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase error: ${response.status} ${text}`);
  }

  return text ? JSON.parse(text) : null;
}

/**
 * API Route Handler
 */
async function handleAPI(request, env, ctx, corsHeaders) {
  const url = new URL(request.url);
  const path = url.pathname.replace('/api', '');
  const method = request.method;

  // Authentication: Simple name-based lookup
  const authHeader = request.headers.get('Authorization');
  let currentUser = null;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const userName = authHeader.replace('Bearer ', '');
    try {
      const travelers = await supabaseRequest(env, `travelers?name=eq.${encodeURIComponent(userName)}`);
      if (travelers && travelers.length > 0) {
        currentUser = travelers[0];
      }
    } catch (e) {
      console.error('Auth error:', e);
    }
  }

  // Routes
  switch (path) {
    case '/login':
      return handleLogin(request, env, corsHeaders);
    
    case '/travelers':
      return handleTravelers(method, env, corsHeaders);
    
    case '/dashboard':
      return handleDashboard(env, corsHeaders);
    
    case '/activities':
      return handleActivities(method, request, currentUser, env, corsHeaders);

    case '/strava/connect':
      return handleStravaConnect(method, request, currentUser, env, corsHeaders);

    case '/strava/status':
      return handleStravaStatus(method, request, currentUser, env, corsHeaders);

    case '/strava/disconnect':
      return handleStravaDisconnect(method, request, currentUser, env, corsHeaders);

    case '/strava/sync':
      return handleStravaSync(method, request, currentUser, env, ctx, corsHeaders);

    case '/readiness':
      return handleReadiness(method, request, currentUser, env, corsHeaders);

    case '/weight':
      return handleWeight(method, request, currentUser, env, corsHeaders);
    
    case '/gear':
      return handleGear(method, request, currentUser, env, corsHeaders);
    
    case '/videos':
      return handleVideos(method, request, env, corsHeaders);
    
    case '/progress/weekly':
      return handleWeeklyProgress(env, corsHeaders);

    default:
      // Check for /activities/:id
      if (path.startsWith('/activities/')) {
        const id = path.replace('/activities/', '');
        return handleActivityById(method, request, id, currentUser, env, corsHeaders);
      }
      return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
  }
}

/**
 * Login Handler
 */
async function handleLogin(request, env, corsHeaders) {
  const { name } = await request.json();
  const travelers = await supabaseRequest(env, `travelers?name=eq.${encodeURIComponent(name)}`);
  
  if (!travelers || travelers.length === 0) {
    return jsonResponse({ error: 'Traveler not found' }, 404, corsHeaders);
  }
  
  return jsonResponse({ 
    success: true, 
    user: travelers[0],
    token: name
  }, 200, corsHeaders);
}

/**
 * Travelers Handler
 */
async function handleTravelers(method, env, corsHeaders) {
  if (method === 'GET') {
    const data = await supabaseRequest(env, 'travelers?order=name.asc');
    return jsonResponse(data, 200, corsHeaders);
  }
  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Dashboard Handler
 *
 * Weekly totals are computed over the unified activity set — manual
 * activities plus Strava-imported activities (Req 4.4).
 */
async function handleDashboard(env, corsHeaders) {
  const weekStart = getMonday(new Date());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  
  const startStr = weekStart.toISOString().split('T')[0];
  const endStr = weekEnd.toISOString().split('T')[0];
  
  const [activities, imported, travelers] = await Promise.all([
    supabaseRequest(
      env, 
      `activities?activity_date=gte.${startStr}&activity_date=lte.${endStr}&select=*,travelers(name)`
    ),
    loadImportedActivities(env, { from: startStr, to: endStr, limit: 200 }),
    supabaseRequest(env, 'travelers?select=id,name').catch(() => []),
  ]);
  decorateTravelerNames(imported, travelers);

  // Unified weekly set: manual + imported (Req 4.4)
  const merged = mergeActivities(activities || [], imported);
  
  const userStats = {};
  merged.forEach(act => {
    const userName = act.travelers?.name || 'Unknown';
    if (!userStats[userName]) {
      userStats[userName] = {
        walking_km: 0,
        walking_count: 0,
        pilates_count: 0,
        other_activities: 0
      };
    }
    
    const type = act.activity_type;
    // Imported Strava walks/hikes count as walking (Req 2.6, 4.4)
    if (type === 'walk' || type === 'hike') {
      userStats[userName].walking_km += parseFloat(act.distance_km || 0);
      userStats[userName].walking_count++;
    } else if (type === 'pilates') {
      userStats[userName].pilates_count++;
    } else {
      userStats[userName].other_activities++;
    }
  });
  
  return jsonResponse({ weekStart, weekEnd, userStats }, 200, corsHeaders);
}

/**
 * Activities Handler
 */
async function handleActivities(method, request, currentUser, env, corsHeaders) {
  if (method === 'GET') {
    const url = new URL(request.url);
    const userId = url.searchParams.get('user_id');
    
    let endpoint = 'activities?select=*,travelers(name)&order=activity_date.desc&limit=50';
    if (userId) {
      endpoint = `activities?user_id=eq.${userId}&select=*,travelers(name)&order=activity_date.desc&limit=50`;
    }
    
    const [manual, imported, travelers] = await Promise.all([
      supabaseRequest(env, endpoint),
      loadImportedActivities(env, { userId: userId || undefined, limit: 50 }),
      supabaseRequest(env, 'travelers?select=id,name').catch(() => []),
    ]);
    decorateTravelerNames(imported, travelers);

    // Unified list: manual activities plus Strava-imported activities,
    // each tagged with `source` (Req 2.6, 2.7, 4.3)
    const merged = mergeActivities(manual || [], imported);
    return jsonResponse(merged, 200, corsHeaders);
  }
  
  if (method === 'POST') {
    if (!currentUser) {
      return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
    }
    
    const activity = await request.json();
    activity.user_id = currentUser.id;
    
    const data = await supabaseRequest(env, 'activities', {
      method: 'POST',
      body: JSON.stringify(activity)
    });
    
    // Update gear if boots were worn
    if (activity.wore_camino_boots && activity.distance_km) {
      await updateGearKm(currentUser.id, activity.distance_km, env);
    }
    
    return jsonResponse(data[0], 201, corsHeaders);
  }
  
  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Strava Connect Handler
 *
 * POST /api/strava/connect (Req 1.2, 1.8)
 * Returns `{ authorizeUrl }` for the SPA to navigate to. The OAuth `state`
 * is a signed, short-lived token binding the current user (Req 1.2).
 */
async function handleStravaConnect(method, request, currentUser, env, corsHeaders) {
  if (method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  if (!env.STRAVA_CLIENT_ID || !env.STRAVA_STATE_SECRET) {
    console.error('Strava connect: missing STRAVA_CLIENT_ID or STRAVA_STATE_SECRET configuration');
    return jsonResponse({ error: 'Strava integration is not configured' }, 500, corsHeaders);
  }

  const origin = new URL(request.url).origin;
  const state = await signState({ userId: currentUser.id }, env.STRAVA_STATE_SECRET);
  const authorizeUrl = buildAuthorizeUrl({
    clientId: env.STRAVA_CLIENT_ID,
    redirectUri: `${origin}${STRAVA_REDIRECT_PATH}`,
    state,
  });

  return jsonResponse({ authorizeUrl }, 200, corsHeaders);
}

/**
 * Strava OAuth Callback Handler
 *
 * GET /auth/strava/callback (Req 1.3, 1.4, 7.1)
 *
 * Public route: no Bearer auth — the signed OAuth `state` token (verified
 * via `verifyState`, HMAC + 10-minute expiry) identifies the user who
 * initiated the connect. Flows:
 *  - `error` param / access denied → redirect `/?strava=cancelled`;
 *    the SPA shows "Strava connection was cancelled." (Req 7.1).
 *  - Invalid/expired/missing state or code → redirect `/?strava=error`.
 *  - Valid state + code → POST the code to the Strava token endpoint
 *    (grant_type=authorization_code), upsert the `strava_connections` row
 *    (athlete_id, access_token, refresh_token, token_expires_at,
 *    status='active', Req 1.4), kick off the initial 90-day import in
 *    `ctx.waitUntil` so the redirect is not delayed (Req 2.1), and
 *    redirect `/?strava=connected`.
 *  - Token exchange failure (network / non-2xx) → redirect
 *    `/?strava=error`; the SPA shows the generic failure toast.
 *
 * Token values never appear in logs (Req 8.4).
 */
async function handleStravaCallback(request, env, ctx) {
  const url = new URL(request.url);
  const origin = url.origin;

  // User denied the authorization request (Req 7.1) → cancelled toast.
  const errorParam = url.searchParams.get('error');
  if (errorParam) {
    return Response.redirect(`${origin}/?strava=cancelled`, 302);
  }
  // No authorization code means the callback cannot proceed at all.
  if (!url.searchParams.get('code')) {
    return Response.redirect(`${origin}/?strava=error`, 302);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  const payload = await verifyState(state, env.STRAVA_STATE_SECRET);
  if (!payload || !env.STRAVA_CLIENT_ID || !env.STRAVA_CLIENT_SECRET) {
    return Response.redirect(`${origin}/?strava=error`, 302);
  }

  // Exchange the authorization code for tokens (Req 1.3).
  let tokenData;
  try {
    const tokenResponse = await fetch(STRAVA_ENDPOINTS.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: env.STRAVA_CLIENT_ID,
        client_secret: env.STRAVA_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenResponse.ok) {
      console.error(
        `Strava code exchange failed: HTTP ${tokenResponse.status}`
      );
      return Response.redirect(`${origin}/?strava=error`, 302);
    }
    tokenData = await tokenResponse.json();
  } catch (err) {
    console.error(`Strava code exchange network failure: ${err.message}`);
    return Response.redirect(`${origin}/?strava=error`, 302);
  }

  if (!tokenData.access_token || !tokenData.refresh_token || !tokenData.athlete?.id) {
    console.error('Strava code exchange returned an incomplete payload');
    return Response.redirect(`${origin}/?strava=error`, 302);
  }

  // Store the connection (service-role only, Req 1.4). `user_id` is UNIQUE
  // so re-connecting the same account overwrites the previous tokens.
  const connectionRow = {
    user_id: payload.userId,
    athlete_id: tokenData.athlete.id,
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token,
    token_expires_at: new Date(tokenData.expires_at * 1000).toISOString(),
    status: 'active',
    last_synced_at: null,
  };

  let stored;
  try {
    stored = await upsertConnection(env, connectionRow);
  } catch (err) {
    console.error(`Strava connection upsert failed (athlete ${tokenData.athlete.id}): ${err.message}`);
    return Response.redirect(`${origin}/?strava=error`, 302);
  }

  const connection = (stored && stored[0]) || { ...connectionRow };

  // Initial 90-day import runs in the background so the redirect is not
  // delayed (Req 2.1); on failure the next cron run retries (Req 7.6).
  if (ctx) {
    const importOpts = env.STRAVA_RETRY_DELAY_MS !== undefined
      ? { retryDelayMs: Number(env.STRAVA_RETRY_DELAY_MS) }
      : {};
    ctx.waitUntil(runInitialImport(env, connection, importOpts));
  }

  return Response.redirect(`${origin}/?strava=connected`, 302);
}

/**
 * Strava Status Handler
 *
 * GET /api/strava/status (Req 4.1, 4.2, 6.1, 3.4, 1.7)
 *
 * Returns the connection indicator payload. Never includes token values —
 * `redactConnection` (src/strava/db.js) strips them; when the connection
 * was revoked the `message` field carries the reconnection prompt.
 */
async function handleStravaStatus(method, request, currentUser, env, corsHeaders) {
  if (method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  let connection = null;
  try {
    connection = await getConnectionByUser(env, currentUser.id);
  } catch (e) {
    // Status reads should not break the dashboard; report unknown state.
    console.error(`Strava status read failed: ${e.message}`);
    return jsonResponse(
      { connected: false, status: null, athleteId: null, lastSyncedAt: null, message: null },
      200,
      corsHeaders
    );
  }

  if (!connection) {
    return jsonResponse(
      { connected: false, status: null, athleteId: null, lastSyncedAt: null, message: null },
      200,
      corsHeaders
    );
  }

  return jsonResponse(redactConnection(connection), 200, corsHeaders);
}

/**
 * Strava Disconnect Handler
 *
 * POST /api/strava/disconnect (Req 1.6, 6.2, 6.1)
 *
 * Deletes the `strava_connections` row (tokens included) in this single
 * request. Imported activities are intentionally retained so training
 * history stays intact.
 */
async function handleStravaDisconnect(method, request, currentUser, env, corsHeaders) {
  if (method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  let existed = false;
  try {
    existed = await deleteConnectionByUser(env, currentUser.id);
  } catch (e) {
    console.error(`Strava disconnect failed: ${e.message}`);
    return jsonResponse({ error: 'Disconnect failed' }, 500, corsHeaders);
  }

  // Idempotent: a repeat call still reports success with no connection.
  // Imported activities are retained (Req 6.2).
  return jsonResponse(
    { success: true, connected: false, deletedConnection: existed },
    200,
    corsHeaders
  );
}

/**
 * Strava Sync Now Handler
 *
 * POST /api/strava/sync (Req 3.3, 3.4, 1.7, 7.2, 7.6)
 *
 * Runs `syncUser` inline and answers within 10 seconds (a 9-second
 * deadline leaves margin for the response). On success returns
 * `{ imported, lastSyncedAt }`. On failure the user's `last_synced_at`
 * is untouched (syncUser only records it after a clean run — Req 7.6) and
 * the SPA shows the retry toast.
 */
const SYNC_NOW_TIMEOUT_MS = 9000;

async function handleStravaSync(method, request, currentUser, env, ctx, corsHeaders) {
  if (method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  let connection;
  try {
    connection = await getConnectionByUser(env, currentUser.id);
  } catch (e) {
    console.error(`Strava sync: status read failed: ${e.message}`);
    return jsonResponse({ error: 'Sync failed — will retry at the next scheduled sync.' }, 500, corsHeaders);
  }

  if (!connection) {
    return jsonResponse({ error: 'Not connected to Strava' }, 400, corsHeaders);
  }

  if (connection.status === 'revoked') {
    // Revoked token: the user must reconnect (Req 1.7, 7.2).
    return jsonResponse(
      { error: 'Your Strava connection needs to be reconnected.' },
      409,
      corsHeaders
    );
  }

  let result;
  try {
    result = await Promise.race([
      syncUser(env, ctx, connection),
      new Promise((_resolve, reject) =>
        setTimeout(
          () => reject(new Error('Sync Now timed out')),
          SYNC_NOW_TIMEOUT_MS
        )
      ),
    ]);
  } catch (e) {
    // Timeout, 429, 5xx or network failure: defer to the next cron run.
    // `last_synced_at` is only updated on a clean run (Req 7.6).
    console.error(`Sync Now failed for athlete ${connection.athlete_id}: ${e.message}`);

    // The refresh call may have marked the connection revoked mid-sync
    // (Req 1.7); surface the reconnection prompt when it did.
    let latest = null;
    try {
      latest = await getConnectionByUser(env, currentUser.id);
    } catch (_) { /* best-effort recheck */ }
    if (latest && latest.status === 'revoked') {
      return jsonResponse(
        { error: 'Your Strava connection needs to be reconnected.' },
        409,
        corsHeaders
      );
    }

    return jsonResponse(
      { error: 'Sync failed — will retry at the next scheduled sync.' },
      502,
      corsHeaders
    );
  }

  // Re-read the connection so `lastSyncedAt` reflects what syncUser
  // actually persisted (Req 3.4).
  let lastSyncedAt = result.lastSyncedAt ?? null;
  let connected = true;
  try {
    const refreshed = await getConnectionByUser(env, currentUser.id);
    if (refreshed) {
      lastSyncedAt = refreshed.last_synced_at ?? lastSyncedAt;
      if (refreshed.status === 'revoked') {
        connected = false;
      }
    }
  } catch (_) { /* keep sync result */ }

  return jsonResponse(
    {
      imported: typeof result.imported === 'number' ? result.imported : 0,
      lastSyncedAt,
      connected,
      message: connected
        ? null
        : 'Your Strava connection needs to be reconnected.',
    },
    200,
    corsHeaders
  );
}

/**
 * Readiness Handler
 *
 * GET /api/readiness (Req 5.4, 5.5)
 *
 * Loads the current user's manual and Strava-imported activities, merges
 * them into the unified shape (src/strava/merge.js), and computes the
 * Camino Readiness Score over the combined set. All-time rows are needed
 * for the longest-walk component, so a generous limit is used for both
 * sources. Imported rows are read through `loadImportedActivities`, which
 * degrades to an empty list when the table is unavailable so manual-only
 * users still get a score.
 *
 * Response: `{ score, label, breakdown }` — score is 0-100, label is one of
 * "Building base" (< 40), "On track" (40-74), "Camino ready" (>= 75)
 * (Req 5.5); breakdown carries per-component achieved/target/points.
 */
async function handleReadiness(method, request, currentUser, env, corsHeaders) {
  if (method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }
  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  const userId = currentUser.id;

  const [manual, imported] = await Promise.all([
    supabaseRequest(
      env,
      `activities?user_id=eq.${encodeURIComponent(userId)}&select=*&order=activity_date.desc&limit=500`
    ).catch(() => []),
    loadImportedActivities(env, { userId, limit: 500 }),
  ]);

  const merged = mergeActivities(manual || [], imported || []);
  const { score, label, breakdown } = computeReadinessScore(
    merged,
    getReadinessConfig(env)
  );

  return jsonResponse({ score, label, breakdown }, 200, corsHeaders);
}

/**
 * Weight Handler
 */
async function handleWeight(method, request, currentUser, env, corsHeaders) {
  if (method === 'GET') {
    const url = new URL(request.url);
    const userId = url.searchParams.get('user_id');
    
    if (!userId) {
      return jsonResponse({ error: 'user_id required' }, 400, corsHeaders);
    }
    
    const data = await supabaseRequest(
      env, 
      `weight_entries?user_id=eq.${userId}&order=entry_date.desc`
    );
    return jsonResponse(data, 200, corsHeaders);
  }
  
  if (method === 'POST') {
    if (!currentUser) {
      return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
    }
    
    const entry = await request.json();
    entry.user_id = currentUser.id;
    
    const data = await supabaseRequest(env, 'weight_entries', {
      method: 'POST',
      body: JSON.stringify(entry)
    });
    
    return jsonResponse(data[0], 201, corsHeaders);
  }
  
  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Gear Handler
 */
async function handleGear(method, request, currentUser, env, corsHeaders) {
  if (method === 'GET') {
    const url = new URL(request.url);
    const userId = url.searchParams.get('user_id') || currentUser?.id;
    
    if (!userId) {
      return jsonResponse({ error: 'user_id required' }, 400, corsHeaders);
    }
    
    const data = await supabaseRequest(
      env,
      `gear_items?user_id=eq.${userId}&order=created_at.desc`
    );
    return jsonResponse(data, 200, corsHeaders);
  }
  
  if (method === 'POST') {
    if (!currentUser) {
      return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
    }
    
    const gear = await request.json();
    gear.user_id = currentUser.id;
    
    const data = await supabaseRequest(env, 'gear_items', {
      method: 'POST',
      body: JSON.stringify(gear)
    });
    
    return jsonResponse(data[0], 201, corsHeaders);
  }
  
  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Videos Handler
 */
async function handleVideos(method, request, env, corsHeaders) {
  if (method === 'GET') {
    const data = await supabaseRequest(env, 'pilates_videos?order=slot_number.asc');
    return jsonResponse(data, 200, corsHeaders);
  }
  
  if (method === 'PUT') {
    const video = await request.json();
    const data = await supabaseRequest(
      env,
      `pilates_videos?slot_number=eq.${video.slot_number}`,
      {
        method: 'PATCH',
        body: JSON.stringify(video)
      }
    );
    return jsonResponse(data[0], 200, corsHeaders);
  }
  
  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Weekly Progress Handler
 */
async function handleWeeklyProgress(env, corsHeaders) {
  const today = new Date();
  const eightWeeksAgo = new Date(today);
  eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56);
  
  const data = await supabaseRequest(
    env,
    `activities?activity_date=gte.${eightWeeksAgo.toISOString().split('T')[0]}&select=*,travelers(name)&order=activity_date.desc`
  );
  
  return jsonResponse(data, 200, corsHeaders);
}

/**
 * Activity by ID Handler (PATCH/DELETE)
 */
async function handleActivityById(method, request, id, currentUser, env, corsHeaders) {
  if (!currentUser) {
    return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
  }

  // Verify this activity belongs to the current user
  const existing = await supabaseRequest(env, `activities?id=eq.${id}&user_id=eq.${currentUser.id}`);
  if (!existing || existing.length === 0) {
    return jsonResponse({ error: 'Not found or not yours' }, 404, corsHeaders);
  }

  if (method === 'PATCH') {
    const updates = await request.json();
    // Prevent overriding ownership
    delete updates.user_id;
    delete updates.id;
    const data = await supabaseRequest(env, `activities?id=eq.${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
    return jsonResponse(data[0], 200, corsHeaders);
  }

  if (method === 'DELETE') {
    await supabaseRequest(env, `activities?id=eq.${id}`, { method: 'DELETE' });
    return jsonResponse({ success: true }, 200, corsHeaders);
  }

  return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
}

/**
 * Helper Functions
 */
function jsonResponse(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  });
}

function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

/**
 * Load Strava-imported activities for the unified views (Req 2.6, 4.4).
 *
 * Reads via the service-role helper first; if that is unavailable (e.g. no
 * SUPABASE_SERVICE_KEY), falls back to the anon key — the RLS policy on
 * `imported_activities` allows SELECT for the anon key (migration 002).
 * A read failure degrades to an empty list so the manual activity view
 * keeps working.
 */
async function loadImportedActivities(env, { userId, from, to, limit = 50 } = {}) {
  try {
    return (await getImportedActivities(env, { userId, from, to, limit })) || [];
  } catch (e) {
    let endpoint = `imported_activities?select=*&order=start_date.desc&limit=${Number.parseInt(limit, 10) || 50}`;
    if (userId) endpoint += `&user_id=eq.${encodeURIComponent(userId)}`;
    if (from)    endpoint += `&start_date=gte.${encodeURIComponent(from)}`;
    if (to)      endpoint += `&start_date=lte.${encodeURIComponent(to)}`;
    try {
      return (await supabaseRequest(env, endpoint)) || [];
    } catch (e2) {
      console.error('imported_activities read failed:', e2);
      return [];
    }
  }
}

/**
 * Attach `travelers: { name }` to raw imported rows (by user_id lookup) so
 * `toUnifiedImported` can pass the relation through, matching the shape the
 * SPA expects from the manual activities query.
 */
function decorateTravelerNames(importedRows, travelers) {
  const nameById = new Map((travelers || []).map((t) => [t.id, t.name]));
  (importedRows || []).forEach((row) => {
    row.travelers = { name: nameById.get(row.user_id) || 'Unknown' };
  });
}

async function updateGearKm(userId, distanceKm, env) {
  try {
    const boots = await supabaseRequest(
      env,
      `gear_items?user_id=eq.${userId}&item_type=eq.boots`
    );
    
    if (boots && boots.length > 0) {
      const boot = boots[0];
      const newTotalKm = parseFloat(boot.total_km || 0) + parseFloat(distanceKm);
      const isReady = newTotalKm >= 100;
      
      await supabaseRequest(
        env,
        `gear_items?id=eq.${boot.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            total_km: newTotalKm,
            is_trail_ready: isReady,
            last_used: new Date().toISOString().split('T')[0]
          })
        }
      );
    }
  } catch (error) {
    console.error('Error updating gear km:', error);
  }
}

// Fallback HTML when Workers Sites assets aren't available
function getIndexHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DelNorte - Camino Training Tracker</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            background: linear-gradient(135deg, #2C5F4F 0%, #1F4438 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            padding: 20px;
        }
        .container {
            max-width: 600px;
            text-align: center;
        }
        .logo { font-size: 48px; margin-bottom: 20px; }
        h1 { font-size: 32px; margin-bottom: 10px; }
        p { font-size: 18px; opacity: 0.9; line-height: 1.6; margin-bottom: 30px; }
        .error-box {
            background: rgba(255, 255, 255, 0.1);
            border: 2px solid rgba(255, 255, 255, 0.3);
            border-radius: 8px;
            padding: 20px;
            margin-top: 30px;
        }
        .error-box h2 { font-size: 20px; margin-bottom: 10px; color: #F4C753; }
        .error-box p { font-size: 14px; opacity: 0.8; }
        code {
            background: rgba(0, 0, 0, 0.3);
            padding: 2px 6px;
            border-radius: 4px;
            font-family: 'Courier New', monospace;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="logo">🥾</div>
        <h1>DelNorte Camino Tracker</h1>
        <p>Your training companion for Camino del Norte</p>
        
        <div class="error-box">
            <h2>⚠️ Configuration Issue</h2>
            <p>Workers Sites assets are not properly configured.</p>
            <p style="margin-top: 15px;">
                The <code>__STATIC_CONTENT_MANIFEST</code> binding is missing.
                This usually means the site assets weren't uploaded correctly.
            </p>
            <p style="margin-top: 15px; font-size: 12px;">
                Try redeploying with: <code>wrangler deploy</code>
            </p>
        </div>
        
        <p style="margin-top: 30px; font-size: 14px;">
            Training Period: November 1, 2026 → June 1, 2027<br>
            <strong>Buen Camino!</strong>
        </p>
    </div>
</body>
</html>`;
}
