/**
 * Tests for src/strava/db.js — Supabase service-role helper
 * Verifies: Req 6.1 (tokens never exposed in API), Req 8.4 (no token
 * values in logs/responses), Req 1.6/6.2 (disconnect retains activities),
 * Req 2.4 (upsert-on-conflict for imported activities).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  serviceRequest,
  getConnectionByUser,
  getConnectionsByStatus,
  upsertConnection,
  patchConnectionByUser,
  updateLastSynced,
  deleteConnectionByUser,
  redactConnection,
  upsertImportedActivities,
  getImportedActivities,
  deleteImportedActivitiesForUser,
} from '../../src/strava/db.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_KEY: 'svc-key-123',
};

/** Build a minimal fetch stub that records calls and returns a preset body. */
function makeFetch(body = [], status = 200) {
  const calls = [];
  const stub = vi.fn(async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  });
  return { stub, calls };
}

afterEach(() => vi.unstubAllGlobals());

// ---------------------------------------------------------------------------
// serviceRequest
// ---------------------------------------------------------------------------
describe('serviceRequest', () => {
  it('uses service role key — never the anon key (Req 6.1, 8.4)', async () => {
    const { stub, calls } = makeFetch([{ id: '1' }]);
    vi.stubGlobal('fetch', stub);

    await serviceRequest(ENV, 'strava_connections?user_id=eq.u1');

    const { init } = calls[0];
    expect(init.headers['apikey']).toBe('svc-key-123');
    expect(init.headers['Authorization']).toBe('Bearer svc-key-123');
  });

  it('throws when SUPABASE_SERVICE_KEY is missing', async () => {
    await expect(
      serviceRequest({ SUPABASE_URL: 'https://x.co' }, 'anything')
    ).rejects.toThrow('SUPABASE_SERVICE_KEY not configured');
  });

  it('throws with status and body on non-OK response', async () => {
    const { stub } = makeFetch('Not found', 404);
    vi.stubGlobal('fetch', stub);

    await expect(serviceRequest(ENV, 'strava_connections')).rejects.toThrow(
      'Supabase service error: 404'
    );
  });

  it('returns null for empty body', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 200 })));
    const result = await serviceRequest(ENV, 'strava_connections');
    expect(result).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getConnectionByUser
// ---------------------------------------------------------------------------
describe('getConnectionByUser', () => {
  it('queries by user_id and returns the first row', async () => {
    const row = { user_id: 'u1', athlete_id: 42, status: 'active' };
    const { stub, calls } = makeFetch([row]);
    vi.stubGlobal('fetch', stub);

    const result = await getConnectionByUser(ENV, 'u1');

    expect(result).toEqual(row);
    expect(calls[0].url).toContain('user_id=eq.u1');
  });

  it('returns null when no row is found', async () => {
    const { stub } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    expect(await getConnectionByUser(ENV, 'missing-user')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getConnectionsByStatus
// ---------------------------------------------------------------------------
describe('getConnectionsByStatus', () => {
  it('defaults to active status', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await getConnectionsByStatus(ENV);

    expect(calls[0].url).toContain('status=eq.active');
  });

  it('accepts explicit status', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await getConnectionsByStatus(ENV, 'revoked');

    expect(calls[0].url).toContain('status=eq.revoked');
  });
});

// ---------------------------------------------------------------------------
// upsertConnection
// ---------------------------------------------------------------------------
describe('upsertConnection', () => {
  it('POSTs with merge-duplicates Prefer header', async () => {
    const { stub, calls } = makeFetch([{ user_id: 'u1' }]);
    vi.stubGlobal('fetch', stub);

    await upsertConnection(ENV, { user_id: 'u1', athlete_id: 7 });

    const { init } = calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers['Prefer']).toContain('resolution=merge-duplicates');
    expect(calls[0].url).toContain('on_conflict=user_id');
  });

  it('injects updated_at automatically', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await upsertConnection(ENV, { user_id: 'u2' });

    const body = JSON.parse(calls[0].init.body);
    expect(body.updated_at).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// patchConnectionByUser
// ---------------------------------------------------------------------------
describe('patchConnectionByUser', () => {
  it('strips user_id from patch body to prevent ownership change', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await patchConnectionByUser(ENV, 'u1', { user_id: 'u2', status: 'revoked' });

    const body = JSON.parse(calls[0].init.body);
    expect(body.user_id).toBeUndefined();
    expect(body.status).toBe('revoked');
  });

  it('targets the correct user_id row', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await patchConnectionByUser(ENV, 'u-abc', { last_synced_at: '2024-01-01T00:00:00Z' });

    expect(calls[0].url).toContain('user_id=eq.u-abc');
  });
});

// ---------------------------------------------------------------------------
// updateLastSynced
// ---------------------------------------------------------------------------
describe('updateLastSynced', () => {
  it('patches last_synced_at without touching tokens', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    const ts = '2025-06-01T03:00:00Z';
    await updateLastSynced(ENV, 'u1', ts);

    const body = JSON.parse(calls[0].init.body);
    expect(body.last_synced_at).toBe(ts);
    expect(body.access_token).toBeUndefined();
    expect(body.refresh_token).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// deleteConnectionByUser
// ---------------------------------------------------------------------------
describe('deleteConnectionByUser', () => {
  it('returns false when no connection exists (Req 1.6)', async () => {
    const { stub } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    const result = await deleteConnectionByUser(ENV, 'ghost');
    expect(result).toBe(false);
  });

  it('issues DELETE and returns true when row exists', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url, method: init?.method ?? 'GET' });
      // First call is the SELECT check; second is the DELETE.
      if (init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify([{ id: 'conn-1' }]), { status: 200 });
    }));

    const result = await deleteConnectionByUser(ENV, 'u1');

    expect(result).toBe(true);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// redactConnection (Req 6.1 — tokens never in API response)
// ---------------------------------------------------------------------------
describe('redactConnection', () => {
  it('omits access_token and refresh_token', () => {
    const row = {
      user_id: 'u1',
      athlete_id: 42,
      access_token: 'SECRET',
      refresh_token: 'MORE_SECRET',
      token_expires_at: '2099-01-01T00:00:00Z',
      status: 'active',
      last_synced_at: '2025-01-01T03:00:00Z',
    };
    const safe = redactConnection(row);

    expect(safe.access_token).toBeUndefined();
    expect(safe.refresh_token).toBeUndefined();
    expect(safe.token_expires_at).toBeUndefined();
    expect(safe.athleteId).toBe(42);
    expect(safe.connected).toBe(true);
    expect(safe.lastSyncedAt).toBe('2025-01-01T03:00:00Z');
  });

  it('sets message on revoked connections (Req 1.7)', () => {
    const safe = redactConnection({ status: 'revoked', athlete_id: 7 });
    expect(safe.connected).toBe(false);
    expect(safe.message).toMatch(/reconnected/i);
  });

  it('returns null for falsy input', () => {
    expect(redactConnection(null)).toBeNull();
    expect(redactConnection(undefined)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// upsertImportedActivities (Req 2.4 — idempotent, no duplicate imports)
// ---------------------------------------------------------------------------
describe('upsertImportedActivities', () => {
  it('returns empty array for empty input without hitting the network', async () => {
    const { stub } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    const result = await upsertImportedActivities(ENV, []);
    expect(result).toEqual([]);
    expect(stub).not.toHaveBeenCalled();
  });

  it('uses merge-duplicates on (user_id, strava_activity_id)', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await upsertImportedActivities(ENV, [
      { user_id: 'u1', strava_activity_id: 101, activity_name: 'Morning Walk' },
    ]);

    expect(calls[0].url).toContain('on_conflict=user_id,strava_activity_id');
    expect(calls[0].init.headers['Prefer']).toContain('resolution=merge-duplicates');
  });

  it('injects imported_at timestamp on each row', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await upsertImportedActivities(ENV, [
      { user_id: 'u1', strava_activity_id: 1 },
      { user_id: 'u1', strava_activity_id: 2 },
    ]);

    const rows = JSON.parse(calls[0].init.body);
    expect(rows).toHaveLength(2);
    expect(rows[0].imported_at).toBeDefined();
    expect(rows[1].imported_at).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// getImportedActivities
// ---------------------------------------------------------------------------
describe('getImportedActivities', () => {
  it('filters by userId, date range, and limit', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await getImportedActivities(ENV, {
      userId: 'u1',
      from: '2024-01-01',
      to: '2024-03-31',
      limit: 50,
    });

    const { url } = calls[0];
    expect(url).toContain('user_id=eq.u1');
    expect(url).toContain('start_date=gte.2024-01-01');
    expect(url).toContain('start_date=lte.2024-03-31');
    expect(url).toContain('limit=50');
  });

  it('defaults to descending date order and limit 200', async () => {
    const { stub, calls } = makeFetch([]);
    vi.stubGlobal('fetch', stub);

    await getImportedActivities(ENV);

    const { url } = calls[0];
    expect(url).toContain('order=start_date.desc');
    expect(url).toContain('limit=200');
  });
});

// ---------------------------------------------------------------------------
// deleteImportedActivitiesForUser
// ---------------------------------------------------------------------------
describe('deleteImportedActivitiesForUser', () => {
  it('targets only the specified user', async () => {
    const { stub, calls } = makeFetch([], 200);
    vi.stubGlobal('fetch', stub);

    await deleteImportedActivitiesForUser(ENV, 'u-del');

    expect(calls[0].url).toContain('user_id=eq.u-del');
    expect(calls[0].init.method).toBe('DELETE');
  });
});
