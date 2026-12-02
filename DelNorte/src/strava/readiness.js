/**
 * Strava Integration - Camino Readiness Score
 *
 * Pure scoring function over the unified activity set (manual + imported,
 * merged into the unified shape: `activity_type`, `activity_date`
 * (YYYY-MM-DD), `distance_km`, `elevation_gain_m`, `source`).
 *
 * Weighted formula (Req 5.4):
 *   40%  weekly distance vs target
 *   30%  longest walk vs Camino daily average
 *   20%  monthly elevation vs target
 *   10%  consistency (active days last 30 days, 20-day cap)
 *
 * Labels (Req 5.5): < 40 "Building base", 40-74 "On track", >= 75
 * "Camino ready".
 */

import { getReadinessConfig } from './config.js';

/** Weights of the four components (sum 100). */
export const WEIGHTS = {
  distance: 40,
  longestWalk: 30,
  elevation: 20,
  consistency: 10,
};

/** Active days in the last 30 days needed for full consistency points. */
export const CONSISTENCY_DAY_TARGET = 20;

/** Day count window for the consistency component. */
export const CONSISTENCY_WINDOW_DAYS = 30;

/** Activity types counted as "walking" for the longest-walk component. */
const WALK_TYPES = new Set(['walk', 'hike']);

/**
 * Monday of the current UTC calendar week of `date` (ISO week starts Monday).
 * Purely UTC so results are independent of the host timezone.
 */
function getMonday(date) {
  const d = new Date(date.getTime());
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function toDateStr(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toNum(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function daysAgo(now, days) {
  const d = new Date(now - days * 24 * 60 * 60 * 1000);
  d.setUTCHours(0, 0, 0, 0);
  return toDateStr(d);
}

/**
 * Compute the Camino Readiness Score.
 *
 * @param {Array<object>} activities unified activities of the current user
 *        (`activity_date` as YYYY-MM-DD, `distance_km`, `elevation_gain_m`,
 *        `activity_type`)
 * @param {object} [config] readiness config as produced by
 *        `getReadinessConfig(env)`; defaults are applied when omitted
 * @param {number} [now=Date.now()] epoch ms (injectable for tests)
 * @returns {{score: number, label: string, breakdown: object}}
 *          `score` in [0, 100] (rounded to 2 decimals), plus per-component
 *          breakdown with achieved value, target, and points awarded
 */
export function computeReadinessScore(activities, config = {}, now = Date.now()) {
  const cfg = { ...getReadinessConfig({}), ...config };
  const list = Array.isArray(activities) ? activities : [];

  const nowDate = new Date(now);
  const weekStartStr = toDateStr(getMonday(nowDate));
  const monthPrefix = toDateStr(new Date(Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    1
  ))).slice(0, 7);
  const activeDaysCutoff = daysAgo(now, CONSISTENCY_WINDOW_DAYS);

  let weeklyKm = 0;
  let monthlyElevationM = 0;
  let longestKm = 0;
  const activeDays = new Set();

  for (const act of list) {
    if (!act || typeof act !== 'object') continue;
    const date = String(act.activity_date ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

    const km = toNum(act.distance_km);
    const elev = toNum(act.elevation_gain_m);

    // Weekly distance: all activities in the current calendar week (Req 5.1).
    if (date >= weekStartStr) weeklyKm += km;

    // Monthly elevation: all activities in the current calendar month (Req 5.3).
    if (date.startsWith(monthPrefix)) monthlyElevationM += elev;

    // Longest walk/hike, all time (Req 5.2).
    if (WALK_TYPES.has(act.activity_type) && km > longestKm) longestKm = km;

    // Active days: any activity within the last 30 days.
    if (date >= activeDaysCutoff) activeDays.add(date);
  }

  const distancePoints =
    Math.min(weeklyKm / cfg.weeklyTargetKm, 1) * WEIGHTS.distance;
  const longestPoints =
    Math.min(longestKm / cfg.caminoDailyAvgKm, 1) * WEIGHTS.longestWalk;
  const elevationPoints =
    Math.min(monthlyElevationM / cfg.monthlyElevationTargetM, 1) * WEIGHTS.elevation;
  const consistencyPoints =
    Math.min(activeDays.size / CONSISTENCY_DAY_TARGET, 1) * WEIGHTS.consistency;

  const score = Math.min(
    Math.max(
      distancePoints + longestPoints + elevationPoints + consistencyPoints,
      0
    ),
    100
  );

  const rounded = Math.round(score * 100) / 100;

  return {
    score: rounded,
    label: readinessLabel(rounded),
    breakdown: {
      distance: {
        weeklyKm: Math.round(weeklyKm * 100) / 100,
        targetKm: cfg.weeklyTargetKm,
        points: Math.round(distancePoints * 100) / 100,
      },
      longestWalk: {
        longestKm: Math.round(longestKm * 100) / 100,
        targetKm: cfg.caminoDailyAvgKm,
        points: Math.round(longestPoints * 100) / 100,
      },
      elevation: {
        monthlyElevationM: Math.round(monthlyElevationM * 100) / 100,
        targetM: cfg.monthlyElevationTargetM,
        points: Math.round(elevationPoints * 100) / 100,
      },
      consistency: {
        activeDays: activeDays.size,
        targetDays: CONSISTENCY_DAY_TARGET,
        points: Math.round(consistencyPoints * 100) / 100,
      },
    },
  };
}

/**
 * Plain-language label for a score (Req 5.5).
 *
 * @param {number} score 0-100
 * @returns {'Building base'|'On track'|'Camino ready'}
 */
export function readinessLabel(score) {
  if (score < 40) return 'Building base';
  if (score < 75) return 'On track';
  return 'Camino ready';
}
