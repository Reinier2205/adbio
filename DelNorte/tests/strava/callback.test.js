/**
 * Task 5.2 — mocked integration tests for GET /auth/strava/callback
 * (Req 1.3, 1.4, 7.1).
 *
 * All external HTTP (Strava token/activities, Supabase) is mocked via a
 * global fetch stub; the initial import runs inside a captured
 * `ctx.waitUntil` so its behaviour can be asserted too.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from '../../src/index.js';
import { signState } from '../../src/strava/state.js';
import { STRAVA_ENDPOINTS } from '../../src/strava/config.js';

const ORIGIN = 'https://camino.example.com';
const STATE_SECRET = 'test-state-secret';

function makeCtx() {
  const pending = [];
  return {
    waitUntil(p) { pending.push(Promise.resolve(p)); },
    async drain() { await Promise.allSettled(pending); },
  };
}

function ok(body) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

/**
 * Route-map fetch stub. Keys are URL prefixes.
 */
function makeFetch(routes) {
  const calls = [];
  const stub = async (input, init) => {
    const url = String(input instanceof URL ? input : input?.url ?? input);
    calls.push({ url, init: init || {} });
    for (const [prefix, handler] of Object.entries(routes)) {
      if (url.startsWith(prefix)) {
        return typeof handler === 'function' ? handler(url, init || {}, calls) : handler;
      }
    }
    return ok([]);
  };
  return { stub, calls };
}

function baseEnv() {
  return {
    SUPABASE_URL: 'https://supabase.test',
    SUPABASE_SERVICE_KEY: 'svc-key',
    STRAVA_CLIENT_ID: 'client-id',
    STRAVA_CLIENT_SECRET: 'client-secret',
    STRAVA_STATE_SECRET: STATE_SECRET,
  };
}

function callCallback(query) {
  const request = new Request(`${ORIGIN}/auth/strava/callback${query}`, { method: 'GET', redirect: 'manual' });
  return worker.fetch(request, undefined, undefined); // env/ctx patched by caller below
}

describe('GET /auth/strava/callback (Req 1.3, 1.4, 7.1)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('redirects to ?strava=cancelled when Strava reports an error (Req 7.1)', async () => {
    const ctx = makeCtx();
    const { stub } = makeFetch({});
    vi.stubGlobal('fetch', stub);

    const request = new Request(`${ORIGIN}/auth/strava/callback?error=access_denied`, { redirect: 'manual' });
    const res = await worker.fetch(request, baseEnv(), ctx);

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/?strava=cancelled`);
  });

  it('redirects to ?strava=error for an invalid state token', async () => {
    const { stub } = makeFetch({});
    vi.stubGlobal('fetch', stub);

    const request = new Request(
      `${ORIGIN}/auth/strava/callback?code=abc&state=tampered.value`,
      { redirect: 'manual' }
    );
    const res = await worker.fetch(request, baseEnv(), makeCtx());

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/?strava=error`);
  });

  it('redirects to ?strava=error when the code exchange fails', async () => {
    const state = await signState({ userId: 'user-1' }, STATE_SECRET);
    const { stub } = makeFetch({
      [STRAVA_ENDPOINTS.token]: new Response('{"message":"bad verification code"}', { status: 400 }),
    });
    vi.stubGlobal('fetch', stub);

    const request = new Request(
      `${ORIGIN}/auth/strava/callback?code=bad&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' }
    );
    const res = await worker.fetch(request, baseEnv(), makeCtx());

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/?strava=error`);
  });

  it('exchanges the code, stores the connection, runs the initial import, and redirects connected', async () => {
    const userId = 'user-1';
    const state = await signState({ userId }, STATE_SECRET);
    const now = Date.now();
    const tokenData = {
      access_token: 'acc-token',
      refresh_token: 'ref-token',
      expires_at: Math.floor((now + 30 * 24 * 3600 * 1000) / 1000),
      athlete: { id: 4242 },
    };

    const stravaActivities = [
      { id: 101, name: 'Morning Walk', sport_type: 'Walk', distance: 5000, moving_time: 3600, total_elevation_gain: 30, start_date: '2026-06-01T08:00:00Z' },
      { id: 102, name: 'Big Hike', sport_type: 'Hike', distance: 18000, moving_time: 14400, total_elevation_gain: 900, start_date: '2026-06-05T07:00:00Z' },
      { id: 103, name: 'Run (not imported)', sport_type: 'Run', distance: 3000, moving_time: 1200, total_elevation_gain: 0, start_date: '2026-06-06T08:00:00Z' },
    ];

    const supabase = {
      connections: [],
      imported: [],
    };

    const { stub, calls } = makeFetch({
      [STRAVA_ENDPOINTS.token]: ok(tokenData),
      [STRAVA_ENDPOINTS.activities]: ok(stravaActivities),
      [`${baseEnv().SUPABASE_URL}/rest/v1/strava_connections`]: (url, init) => {
        if ((init.method || 'GET') === 'POST') {
          const body = JSON.parse(init.body);
          supabase.connections = [body];
          return ok([{ ...body, id: 'conn-1' }]);
        }
        return ok([]);
      },
      [`${baseEnv().SUPABASE_URL}/rest/v1/imported_activities`]: (url, init) => {
        if ((init.method || 'GET') === 'POST') {
          const body = JSON.parse(init.body);
          supabase.imported.push(...body);
          return ok(body);
        }
        return ok([]);
      },
    });
    vi.stubGlobal('fetch', stub);

    const ctx = makeCtx();
    const request = new Request(
      `${ORIGIN}/auth/strava/callback?code=good&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' }
    );
    const res = await worker.fetch(request, baseEnv(), ctx);

    // Success redirect (Req 1.3)
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/?strava=connected`);

    // Connection row stored via the service key (Req 1.4)
    expect(supabase.connections).toHaveLength(1);
    const conn = supabase.connections[0];
    expect(conn.user_id).toBe(userId);
    expect(conn.athlete_id).toBe(4242);
    expect(conn.access_token).toBe('acc-token');
    expect(conn.refresh_token).toBe('ref-token');
    expect(conn.status).toBe('active');
    expect(conn.token_expires_at).toBe(new Date(tokenData.expires_at * 1000).toISOString());

    // Authorization-code exchange payload (Req 1.3)
    const tokenCall = calls.find((c) => c.url === STRAVA_ENDPOINTS.token);
    expect(tokenCall).toBeTruthy();
    expect(JSON.parse(tokenCall.init.body)).toEqual({
      client_id: 'client-id',
      client_secret: 'client-secret',
      code: 'good',
      grant_type: 'authorization_code',
    });

    // Initial import ran via ctx.waitUntil and stored only Walk/Hike (Req 2.1, 2.2)
    await ctx.drain();
    expect(supabase.imported).toHaveLength(2);
    expect(supabase.imported.map((r) => r.strava_activity_id).sort()).toEqual([101, 102]);

    // The connection upsert used the service role key, not the anon key (Req 6.1)
    const connCall = calls.find((c) => c.url.includes('strava_connections') && c.init.method === 'POST');
    expect(connCall.init.headers.apikey).toBe('svc-key');
  });

  it('still redirects connected when the background import fails (Req 7.6)', async () => {
    const userId = 'user-2';
    const state = await signState({ userId }, STATE_SECRET);
    const tokenData = {
      access_token: 'acc',
      refresh_token: 'ref',
      expires_at: Math.floor((Date.now() + 30 * 24 * 3600 * 1000) / 1000),
      athlete: { id: 7 },
    };
    const { stub } = makeFetch({
      [STRAVA_ENDPOINTS.token]: ok(tokenData),
      [STRAVA_ENDPOINTS.activities]: new Response('boom', { status: 500 }),
      [`${baseEnv().SUPABASE_URL}/rest/v1/strava_connections`]: (url, init) =>
        (init.method || 'GET') === 'POST'
          ? ok([{ ...JSON.parse(init.body), id: 'conn-2', last_synced_at: null }])
          : ok([]),
      [`${baseEnv().SUPABASE_URL}/rest/v1/imported_activities`]: ok([]),
    });
    vi.stubGlobal('fetch', stub);

    const ctx = makeCtx();
    const request = new Request(
      `${ORIGIN}/auth/strava/callback?code=x&state=${encodeURIComponent(state)}`,
      { redirect: 'manual' }
    );
    // Pass STRAVA_RETRY_DELAY_MS=0 so retries don't sleep 30 s each in tests
    const env = { ...baseEnv(), STRAVA_RETRY_DELAY_MS: '0' };
    const res = await worker.fetch(request, env, ctx);

    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/?strava=connected`);

    // waitUntil promise settles (import failed, logged, connection intact)
    await ctx.drain();
  });
});
