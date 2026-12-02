import { describe, it, expect, vi, afterEach } from 'vitest';
import { needsRefresh, refreshAccessToken, REFRESH_MARGIN_MS } from '../src/strava/tokens.js';
import { STRAVA_ENDPOINTS } from '../src/strava/config.js';

describe('needsRefresh (Req 1.5, 3.2)', () => {
  const now = 1_700_000_000_000;

  it('is pure and depends only on expiry and now', () => {
    expect(needsRefresh(now - 1000, now)).toBe(true); // already expired
    expect(needsRefresh(now + REFRESH_MARGIN_MS + 1, now)).toBe(false); // far future
    expect(needsRefresh(now + REFRESH_MARGIN_MS, now)).toBe(true); // exactly at margin
    expect(needsRefresh(now + REFRESH_MARGIN_MS - 1, now)).toBe(true); // inside margin
  });

  it('accepts ISO string expiry and rejects invalid values', () => {
    expect(needsRefresh(new Date(now - 60_000).toISOString(), now)).toBe(true);
    expect(needsRefresh(new Date(now + REFRESH_MARGIN_MS * 3).toISOString(), now)).toBe(false);
    expect(needsRefresh('not-a-date', now)).toBe(true);
    expect(needsRefresh(undefined, now)).toBe(true);
  });
});

describe('refreshAccessToken (Req 1.5, 7.2)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const baseEnv = {
    STRAVA_CLIENT_ID: 'cid',
    STRAVA_CLIENT_SECRET: 'csecret',
    SUPABASE_URL: 'https://sb.example',
    SUPABASE_SERVICE_KEY: 'svc-key',
  };
  const conn = {
    user_id: 'u1',
    athlete_id: 42,
    refresh_token: 'r-token',
  };

  it('persists new tokens on success', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url, init });
      if (url === STRAVA_ENDPOINTS.token) {
        return new Response(
          JSON.stringify({ access_token: 'a2', refresh_token: 'r2', expires_at: 9999999999 }),
          { status: 200 }
        );
      }
      return new Response('[]', { status: 200 });
    }));

    const result = await refreshAccessToken(baseEnv, conn);

    expect(result.revoked).toBe(false);
    expect(result.accessToken).toBe('a2');
    expect(result.refreshToken).toBe('r2');
    expect(calls.some((c) => c.url === STRAVA_ENDPOINTS.token)).toBe(true);
    const supabaseCall = calls.find((c) => c.url.includes('strava_connections'));
    expect(supabaseCall.init.headers['Authorization']).toBe('Bearer svc-key');
    const body = JSON.parse(supabaseCall.init.body);
    expect(body.access_token).toBe('a2');
    expect(body.status).toBe('active');
  });

  it('marks connection revoked on HTTP 400 invalid grant', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url, init });
      if (url === STRAVA_ENDPOINTS.token) {
        return new Response('{"message":"Bad Request"}', { status: 400 });
      }
      return new Response('[]', { status: 200 });
    }));

    const result = await refreshAccessToken(baseEnv, conn);

    expect(result.revoked).toBe(true);
    const supabaseCall = calls.find((c) => c.url.includes('strava_connections'));
    expect(JSON.parse(supabaseCall.init.body).status).toBe('revoked');
  });

  it('throws on network failure without touching the connection row', async () => {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      calls.push({ url });
      if (url === STRAVA_ENDPOINTS.token) throw new Error('boom');
      return new Response('[]', { status: 200 });
    }));

    await expect(refreshAccessToken(baseEnv, conn)).rejects.toThrow('network failure');
    expect(calls.filter((c) => c.url.includes('strava_connections'))).toHaveLength(0);
  });
});
