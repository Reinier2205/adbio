/**
 * Strava Integration - Field Mapping Module
 *
 * Pure functions mapping Strava API v3 activity payloads to
 * `imported_activities` rows (Req 2.3) and projecting those rows into the
 * unified activity API shape. Also implements the sport-type filter
 * (Req 2.2): Walk and Hike are always admitted; optional types are
 * admitted only when configured.
 */

import { MANDATORY_SPORTS, SPORT_TYPE_MAP } from './config.js';

/**
 * Map a Strava activity payload to an `imported_activities` row.
 *
 * Field table (Req 2.3):
 *   name                -> activity_name
 *   distance (m)        -> distance_meters
 *   moving_time (s)     -> moving_time_seconds
 *   total_elevation_gain-> elevation_gain
 *   start_date          -> start_date (UTC date part, YYYY-MM-DD)
 *   sport_type          -> activity_type (canonical internal type)
 * Plus (Req 2.5): source = 'strava', imported_at = current UTC datetime.
 *
 * @param {object} stravaActivity Strava /athlete/activities entry
 * @param {string} userId traveler id (Supabase UUID)
 * @param {number} [now=Date.now()] epoch ms (injectable for tests; used for imported_at)
 * @returns {object} imported_activities row (snake_case, ready for Supabase insert)
 */
export function mapStravaActivity(stravaActivity, userId, now = Date.now()) {
  if (!stravaActivity || typeof stravaActivity !== 'object') {
    throw new TypeError('mapStravaActivity: stravaActivity must be an object');
  }
  if (typeof stravaActivity.id !== 'number') {
    throw new TypeError('mapStravaActivity: missing numeric Strava activity id');
  }

  const sportType = String(stravaActivity.sport_type ?? stravaActivity.type ?? 'Other');
  const internalType = SPORT_TYPE_MAP[sportType] ?? 'other';

  const distanceMeters = Number(stravaActivity.distance ?? 0);
  const movingTimeSeconds = Number(stravaActivity.moving_time ?? 0);
  const elevationGain = Number(stravaActivity.total_elevation_gain ?? 0);

  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    throw new RangeError(`mapStravaActivity: invalid distance for activity ${stravaActivity.id}`);
  }
  if (!Number.isFinite(movingTimeSeconds) || movingTimeSeconds <= 0) {
    throw new RangeError(`mapStravaActivity: invalid moving_time for activity ${stravaActivity.id}`);
  }

  // start_date is an ISO-8601 string ("2025-01-31T09:14:32Z"); the row stores
  // the date part only.
  const startDate = String(stravaActivity.start_date ?? '').slice(0, 10);

  return {
    user_id: userId,
    strava_activity_id: stravaActivity.id,
    activity_name: stravaActivity.name ?? null,
    activity_type: internalType,
    distance_meters: distanceMeters,
    moving_time_seconds: Math.round(movingTimeSeconds),
    elevation_gain: Number.isFinite(elevationGain) && elevationGain > 0 ? elevationGain : 0,
    start_date: startDate,
    source: 'strava',
    imported_at: new Date(now).toISOString(),
  };
}

/**
 * Filter Strava activities by configured sport types (Req 2.2).
 *
 * Walk and Hike inputs are always kept. All other Strava sport types are
 * kept only when present in `configuredSports` (the output of
 * `getEnabledSports(env)` from config.js).
 *
 * @param {Array<object>} activities Strava activity payloads
 * @param {string[]} configuredSports enabled Strava sport_types (e.g. ['Walk','Hike'])
 * @returns {Array<object>} activities whose sport_type is admitted
 */
export function filterBySport(activities, configuredSports = []) {
  const allowed = new Set([...MANDATORY_SPORTS, ...configuredSports]);
  return activities.filter((a) => allowed.has(String(a?.sport_type ?? a?.type ?? '')));
}

/**
 * Project an `imported_activities` row into the unified activity API shape.
 *
 * Unified shape: `{ id, source, activity_type, activity_date, name,
 * distance_km, duration_min, elevation_gain_m, editable }` where imported
 * rows derive `distance_km = distance_meters / 1000` and
 * `duration_min = round(moving_time_seconds / 60)` (design, Data Models).
 * The id is prefixed `st-<strava_activity_id>` so it can never collide with
 * manual activity UUIDs (Req 2.6, 4.3).
 *
 * @param {object} row imported_activities row (snake_case)
 * @returns {object} unified activity (editable: false — Strava rows are read-only)
 */
export function toUnifiedActivity(row) {
  const distanceMeters = Number(row.distance_meters ?? 0);
  const movingSeconds = Number(row.moving_time_seconds ?? 0);

  return {
    id: `st-${row.strava_activity_id}`,
    source: 'strava',
    activity_type: row.activity_type,
    activity_date: String(row.start_date ?? '').slice(0, 10),
    name: row.activity_name ?? null,
    distance_km: Math.round((distanceMeters / 1000) * 100) / 100,
    duration_min: Math.round(movingSeconds / 60),
    elevation_gain_m: Number(row.elevation_gain ?? 0),
    editable: false,
  };
}
