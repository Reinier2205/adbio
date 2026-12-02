/**
 * Unit tests for src/strava/sync.js
 *
 * All external HTTP (Strava + Supabase REST) is mocked via a stubbed global
 * fetch; the Supabase side records calls so we can assert that
 * `last_synced_at` (PATCH on strava_connections) only happens on success.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  syncUser,
  runInitialImport,
  importBatch,
  StravaRateLimitError,
  StravaRevokedError,
} from '../../src/strava/sync.js';

const SUPABASE_URL = 'https://supabase.test';
const stravaActivitiesUrl = 'https://www.strava.com/api/v3/athlete/activities';
const stravaTokenUrl = 'https://www.strava.com/oauth/token';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function makeStravaActivity(overrides = {}) {
  return {
    id: 1234567,
    name: 'Morning Walk',
    sport_type: 'Walk',
    distance: 5321.5,
    moving_time: 3600,
    total_elevation_gain: 120,
    start_date: '2025-06-01T08:00:00Z',
    ...overrides,
  };
}

function makeConnection(overrides = {}) {
  return {
    user_id: 'user-uuid-1',
    athlete_id: 999,
    access_token: 'at-1',
    refresh_token: 'rt-1',
    token_expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), // valid
    status: 'active',
    last_synced_at: null,
    ...overrides,
  };
}

/** Build a fetch stub: `strava` handles strava.com, `supabase` handles supabase REST. */
function stubFetch({ strava, supabase = vi.fn(() => json([], 200)) }) {
  const calls = [];
  const fn = async (input, init) => {
    const url = String(input instanceof URL ? input : input.url ?? input);
    calls.push({ url, init, order: calls.length });
    if (url.includes('strava.com')) return strava({ url, init, calls });
    if (url.includes('supabase.test')) return supabase({ url, init, calls });
    throw new Error(`unexpected fetch: ${url}`);
  };
  vi.stubGlobal('fetch', vi.fn(fn));
  return { calls };
}

describe('syncUser', () => {
  const env = {
    SUPABASE_URL,
    SUPABASE_SERVICE_KEY: 'svc-key',
    STRAVA_CLIENT_ID: 'cid',
    STRAVA_CLIENT_SECRET: 'csecret',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('updates last_synced_at (PATCH strava_connections) only after a successful sync', async () => {
    const activity = makeStravaActivity();
    const patched = [];
    stubFetch({
      strava: () => json([activity]),
      supabase: ({ url, init }) => {
        if (url.includes('imported_activities') && init?.method !== 'DELETE') return json([{}]);
        if (url.includes('strava_connections') && init?.method === 'PATCH') {
          patched.push(JSON.parse(init.body));
          return json([{}]);
        }
        return json([], 200);
      },
    });

    const conn = makeConnection({ last_synced_at: new Date().toISOString() });
    const result = await syncUser(env, null, conn, { retryDelayMs: 0 });

    expect(result.imported).toBe(1);
    expect(result.lastSyncedAt).toBeTruthy();
    expect(patched).toHaveLength(1);
    expect(patched[0].last_synced_at).toBe(result.lastSyncedAt);
  });

  it('refreshes the token before fetching activities when expired (Req 3.2)', async () => {
    let tokenCalledAt = null;
    let activitiesCalledAt = null;
    stubFetch({
      strava: ({ url, calls }) => {
        if (url === stravaTokenUrl) {
          tokenCalledAt = calls.find((c) => c.url === stravaTokenUrl).order;
          return json({ access_token: 'at-2', refresh_token: 'rt-2', expires_at: Math.floor(Date.now() / 1000) + 3600 });
        }
        if (url.startsWith(stravaActivitiesUrl)) {
          activitiesCalledAt = calls.find((c) => c.url.startsWith(stravaActivitiesUrl)).order;
          return json([]);
        }
        return json([]);
      },
      supabase: () => json([{}]),
    });

    const conn = makeConnection({ token_expires_at: new Date(Date.now() - 1000).toISOString() });
    await syncUser(env, null, conn, { retryDelayMs: 0 });

    expect(tokenCalledAt).not.toBeNull();
    expect(activitiesCalledAt).not.toBeNull();
    expect(tokenCalledAt).toBeLessThan(activitiesCalledAt);
  });

  it('429 from Strava aborts the user sync and leaves last_synced_at untouched (Req 3.5, 7.6)', async () => {
    let patched = 0;
    stubFetch({
      strava: ({ url }) => {
        if (url.startsWith(stravaActivitiesUrl)) return json({ message: 'Rate Limit Exceeded' }, 429);
        return json([]);
      },
      supabase: ({ init }) => {
        if (init?.method === 'PATCH') patched++;
        return json([{}]);
      },
    });

    const conn = makeConnection({ last_synced_at: new Date().toISOString() });
    await expect(syncUser(env, null, conn, { retryDelayMs: 0 })).rejects.toThrow(StravaRateLimitError);
    expect(patched).toBe(0);
  });

  it('retries a 5xx once and succeeds; max 3 attempts then defers (Req 7.4, 8.5)', async () => {
    let attempts = 0;
    const { calls } = stubFetch({
      strava: () => {
        attempts++;
        if (attempts < 2) return json({}, 500);
        return json([makeStravaActivity()]);
      },
      supabase: () => json([{}]),
    });

    const conn = makeConnection({ last_synced_at: new Date().toISOString() });
    const result = await syncUser(env, null, conn, { retryDelayMs: 0 });
    expect(attempts).toBe(2);
    expect(result.imported).toBe(1);
    expect(calls.filter((c) => c.url.startsWith(stravaActivitiesUrl))).toHaveLength(2);
  });

  it('gives up after 3 attempts on persistent 5xx and never patches last_synced_at', async () => {
    let patched = 0;
    let attempts = 0;
    stubFetch({
      strava: () => {
        attempts++;
        return json({}, 503);
      },
      supabase: ({ init }) => {
        if (init?.method === 'PATCH') patched++;
        return json([{}]);
      },
    });

    const conn = makeConnection({ last_synced_at: new Date().toISOString() });
    await expect(syncUser(env, null, conn, { retryDelayMs: 0 })).rejects.toThrow(/503/);
    expect(attempts).toBe(3);
    expect(patched).toBe(0);
  });

  it('marks the connection revoked and aborts when refresh returns 400 (Req 1.7, 7.2)', async () => {
    const statuses = [];
    stubFetch({
      strava: ({ url }) => {
        if (url === stravaTokenUrl) return json({ message: 'Bad Request' }, 400);
        return json([]);
      },
      supabase: ({ url, init }) => {
        if (url.includes('strava_connections') && init?.method === 'PATCH') {
          statuses.push(JSON.parse(init.body).status);
        }
        return json([{}]);
      },
    });

    const conn = makeConnection({ token_expires_at: new Date(Date.now() - 1000).toISOString() });
    await expect(syncUser(env, null, conn, { retryDelayMs: 0 })).rejects.toThrow(StravaRevokedError);
    expect(statuses).toContain('revoked');
  });

  it('initial window: uses a 90-day after epoch, filters to Walk/Hike, and caps at 100 (Req 2.1, 2.2)', async () => {
    const activities = Array.from({ length: 100 }, (_, i) =>
      makeStravaActivity({ id: 1000 + i, sport_type: i % 2 ? 'Walk' : 'Ride' })
    );
    let fetchedUrl = null;
    let storedRows = [];
    stubFetch({
      strava: ({ url }) => {
        if (url.startsWith(stravaActivitiesUrl)) {
          fetchedUrl = url;
          const page = new URL(url).searchParams.get('page');
          return json(page === '1' ? activities : []);
        }
        return json([]);
      },
      supabase: ({ url, init }) => {
        if (url.includes('imported_activities') && init?.method === 'POST') {
          storedRows = JSON.parse(init.body);
          return json(storedRows.map(() => ({})));
        }
        return json([{}]);
      },
    });

    const conn = makeConnection(); // last_synced_at null -> initial import
    const result = await syncUser(env, null, conn, { retryDelayMs: 0 });

    const afterParam = new URL(fetchedUrl).searchParams.get('after');
    const expectedAfter = Math.floor((Date.now() - 90 * 24 * 3600 * 1000) / 1000);
    expect(Number(afterParam)).toBeGreaterThan(expectedAfter - 60);
    expect(Number(afterParam)).toBeLessThan(expectedAfter + 60);
    expect(new URL(fetchedUrl).searchParams.get('per_page')).toBe('100');
    // Only the 50 Walk activities are imported; Ride is not enabled by default.
    expect(result.imported).toBe(50);
    expect(storedRows).toHaveLength(50);
    expect(storedRows.every((r) => r.activity_type === 'walk')).toBe(true);
  });
});

describe('runInitialImport', () => {
  const env = { SUPABASE_URL, SUPABASE_SERVICE_KEY: 'svc-key' };

  afterEach(() => vi.unstubAllGlobals());

  it('returns null and does not throw when the sync fails', async () => {
    stubFetch({
      strava: ({ url }) => (url.startsWith(stravaActivitiesUrl) ? json({}, 429) : json([])),
      supabase: () => json([]),
    });
    const conn = makeConnection();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await runInitialImport(env, conn, { retryDelayMs: 0 });
    expect(result).toBeNull();
    errSpy.mockRestore();
  });
});

describe('importBatch', () => {
  it('imports only configured sport types and maps fields (Req 2.2, 2.3)', async () => {
    let stored = null;
    stubFetch({
      supabase: ({ init }) => {
        if (init?.method === 'POST') stored = JSON.parse(init.body);
        return json(stored?.map(() => ({})) ?? []);
      },
      strava: () => json([]),
    });
    const env = { SUPABASE_URL, SUPABASE_SERVICE_KEY: 'k' };
    const n = await importBatch(
      env,
      [makeStravaActivity(), makeStravaActivity({ id: 2, sport_type: 'Hike' }), makeStravaActivity({ id: 3, sport_type: 'Run' })],
      'user-uuid-1'
    );
    expect(n).toBe(2);
    expect(stored.map((r) => r.activity_type).sort()).toEqual(['hike', 'walk']);
    expect(stored[0].user_id).toBe('user-uuid-1');
    expect(stored[0].source).toBe('strava');
  });
});
