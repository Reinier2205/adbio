/**
 * Strava Integration - Configuration Module
 *
 * Pure constants and helpers for the Strava OAuth 2.0 / API v3 integration.
 * No `env` access happens at import time; env-dependent values are resolved
 * through the exported resolver functions so the module stays testable.
 */

/** OAuth / API endpoints (Strava API v3). */
export const STRAVA_ENDPOINTS = {
  authorize: 'https://www.strava.com/oauth/authorize',
  token: 'https://www.strava.com/oauth/token',
  activities: 'https://www.strava.com/api/v3/athlete/activities',
};

/** OAuth scopes requested on connect (read-only integration). */
export const STRAVA_SCOPES = 'read,activity:read_all';

/** Initial import window in days (Req 2.1). */
export const IMPORT_WINDOW_DAYS = 90;

/** Maximum activities fetched during the initial import (Req 2.1). */
export const MAX_INITIAL_IMPORT = 100;

/** Activities fetched per page for incremental syncs. */
export const SYNC_PAGE_SIZE = 100;

/** Overlap guard in seconds when computing the `after` epoch (idempotent upserts). */
export const SYNC_OVERLAP_SECONDS = 3600;

/**
 * Strava `sport_type` values that are always imported (Req 2.2).
 */
export const MANDATORY_SPORTS = ['Walk', 'Hike'];

/**
 * Strava `sport_type` values that may be enabled per deployment via the
 * `STRAVA_EXTRA_SPORTS` var. Disabled by default (Req 2.2).
 */
export const OPTIONAL_SPORTS = ['Run', 'Ride', 'Gym', 'Other', 'TrailRun', 'VirtualRide'];

/**
 * Canonical map: Strava `sport_type` -> internal `activity_type`.
 * Unknown sport types map to `other` (and are only imported when `Other`
 * is explicitly enabled via configuration).
 */
export const SPORT_TYPE_MAP = {
  Walk: 'walk',
  Hike: 'hike',
  Run: 'run',
  Ride: 'cycle',
  VirtualRide: 'cycle',
  TrailRun: 'run',
  Gym: 'gym',
  Other: 'other',
};

/**
 * Resolve the effective sport-type configuration for a deployment.
 *
 * Walk and Hike are always enabled; Run, Cycling (Ride), Gym and Other are
 * opt-in via the comma-separated `env.STRAVA_EXTRA_SPORTS` var
 * (e.g. "Run,Ride"). Values are matched case-insensitively against the
 * Strava sport_type names and may also be given as internal types
 * (run, cycle, cycling, gym, other).
 *
 * @param {object} env Worker env
 * @returns {string[]} enabled Strava sport_types, always including Walk and Hike
 */
export function getEnabledSports(env = {}) {
  const extras = String(env.STRAVA_EXTRA_SPORTS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const enabled = new Set(MANDATORY_SPORTS);

  for (const extra of extras) {
    for (const [sport, internal] of Object.entries(SPORT_TYPE_MAP)) {
      if (
        sport.toLowerCase() === extra ||
        internal === extra ||
        (internal === 'cycle' && extra === 'cycling')
      ) {
        enabled.add(sport);
      }
    }
  }

  return [...enabled];
}

/**
 * Readiness score configuration, overridable via Worker vars
 * (READINESS_WEEKLY_TARGET_KM, CAMINO_DAILY_AVG_KM, READINESS_ELEVATION_TARGET_M).
 *
 * @param {object} env Worker env
 * @returns {{weeklyTargetKm: number, caminoDailyAvgKm: number, monthlyElevationTargetM: number}}
 */
export function getReadinessConfig(env = {}) {
  const num = (v, dflt) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : dflt;
  };
  return {
    weeklyTargetKm: num(env.READINESS_WEEKLY_TARGET_KM, 40),
    caminoDailyAvgKm: num(env.CAMINO_DAILY_AVG_KM, 25),
    monthlyElevationTargetM: num(env.READINESS_ELEVATION_TARGET_M, 600),
  };
}

/**
 * Strava OAuth redirect path served by this Worker.
 */
export const STRAVA_REDIRECT_PATH = '/auth/strava/callback';

/**
 * Build the Strava authorization URL.
 *
 * @param {object} params
 * @param {string} params.clientId
 * @param {string} params.redirectUri origin + STRAVA_REDIRECT_PATH
 * @param {string} params.state signed OAuth state token
 * @returns {string} authorize URL
 */
export function buildAuthorizeUrl({ clientId, redirectUri, state }) {
  const url = new URL(STRAVA_ENDPOINTS.authorize);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('approval_prompt', 'auto');
  url.searchParams.set('scope', STRAVA_SCOPES);
  url.searchParams.set('state', state);
  return url.toString();
}
