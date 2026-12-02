/**
 * Unit tests for src/strava/readiness.js (task 3.1).
 * Property-based tests (Property 5) are covered separately in task 3.2.
 */
import { describe, it, expect } from 'vitest';
import {
  computeReadinessScore,
  readinessLabel,
  WEIGHTS,
  CONSISTENCY_DAY_TARGET,
} from '../../src/strava/readiness.js';

// Wednesday, 2025-06-11T12:00:00Z — week starts Monday 2025-06-09,
// current month 2025-06, last-30-days cutoff 2025-05-12.
const NOW = Date.UTC(2025, 5, 11, 12);

const DEFAULTS = { weeklyTargetKm: 40, caminoDailyAvgKm: 25, monthlyElevationTargetM: 600 };

function act(overrides = {}) {
  return {
    activity_type: 'walk',
    activity_date: '2025-06-10',
    distance_km: 0,
    elevation_gain_m: 0,
    source: 'manual',
    ...overrides,
  };
}

describe('computeReadinessScore', () => {
  it('returns 0 with label "Building base" for an empty activity set', () => {
    const r = computeReadinessScore([], DEFAULTS, NOW);
    expect(r.score).toBe(0);
    expect(r.label).toBe('Building base');
  });

  it('awards all 100 points at full targets across the four components', () => {
    const activities = [
      // weekly 40km: 8 x 5km walks this week (Monday + Tuesday)
      ...Array.from({ length: 8 }, (_, i) =>
        act({ activity_date: i % 2 === 0 ? '2025-06-09' : '2025-06-10', distance_km: 5 })
      ),
      // longest walk 25km (all time, outside current week/month)
      act({ activity_date: '2025-04-01', distance_km: 25, elevation_gain_m: 0 }),
      // monthly elevation 600m
      act({ activity_date: '2025-06-02', distance_km: 0, elevation_gain_m: 600 }),
    ];
    // 19 distinct active days in the last 30 days + the 3 above >= 20
    for (let d = 12; d <= 30; d++) {
      activities.push(
        act({ activity_date: `2025-05-${String(d).padStart(2, '0')}`, distance_km: 0.1 })
      );
    }

    const r = computeReadinessScore(activities, DEFAULTS, NOW);
    expect(r.breakdown.consistency.activeDays).toBeGreaterThanOrEqual(
      CONSISTENCY_DAY_TARGET
    );
    expect(r.score).toBe(100);
    expect(r.label).toBe('Camino ready');
  });

  it('computes the 40/30/20/10 weighted components from real inputs', () => {
    // 20km total this week = half of 40km target → 20 distance points
    // longest walk 12.5km = half of 25km target → 15 longestWalk points
    // 300m elevation this month = half of 600m target → 10 elevation points
    // 10 distinct active days in last 30 = half of 20 → 5 consistency points
    const thisWeekDate1 = '2025-06-09';
    const thisWeekDate2 = '2025-06-10';
    const activities = [
      // Two walks in the current week totalling 20km
      act({ activity_date: thisWeekDate1, distance_km: 10, elevation_gain_m: 150 }),
      act({ activity_date: thisWeekDate2, distance_km: 10, elevation_gain_m: 150 }),
      // Longest walk all-time = 12.5km (previous month, outside this week)
      act({ activity_date: '2025-04-15', distance_km: 12.5, elevation_gain_m: 0 }),
      // 8 more distinct days in the last 30 days (bringing active-day total to 10)
      ...Array.from({ length: 8 }, (_, i) =>
        act({ activity_date: `2025-05-${String(14 + i).padStart(2, '0')}`, distance_km: 0 })
      ),
    ];
    const r = computeReadinessScore(activities, DEFAULTS, NOW);
    expect(r.breakdown.distance.weeklyKm).toBe(20);
    expect(r.breakdown.distance.points).toBe(20);
    expect(r.breakdown.longestWalk.longestKm).toBe(12.5);
    expect(r.breakdown.longestWalk.points).toBe(15);
    expect(r.breakdown.elevation.monthlyElevationM).toBe(300);
    expect(r.breakdown.elevation.points).toBe(10);
    expect(r.breakdown.consistency.activeDays).toBe(10);
    expect(r.breakdown.consistency.points).toBe(5);
    expect(r.score).toBe(50);
    expect(r.label).toBe('On track');
  });

  it('caps each component at its weight when inputs exceed targets', () => {
    const activities = [
      act({ activity_date: '2025-06-10', distance_km: 500, elevation_gain_m: 5000 }),
      ...Array.from({ length: 20 }, (_, i) =>
        act({ activity_date: `2025-05-${String(12 + i).padStart(2, '0')}`, distance_km: 0.5 })
      ),
    ];
    const r = computeReadinessScore(activities, DEFAULTS, NOW);
    expect(r.breakdown.distance.points).toBe(WEIGHTS.distance);
    expect(r.breakdown.longestWalk.points).toBe(WEIGHTS.longestWalk);
    expect(r.breakdown.elevation.points).toBe(WEIGHTS.elevation);
    expect(r.breakdown.consistency.points).toBe(WEIGHTS.consistency);
    expect(r.score).toBe(100);
  });

  it('counts walks and hikes for the longest walk but not other types', () => {
    const activities = [
      act({ activity_type: 'pilates', distance_km: 99, activity_date: '2025-06-10' }),
      act({ activity_type: 'hike', distance_km: 18, activity_date: '2025-05-01' }),
      act({ activity_type: 'walk', distance_km: 10, activity_date: '2025-05-02' }),
    ];
    const r = computeReadinessScore(activities, DEFAULTS, NOW);
    expect(r.breakdown.longestWalk.longestKm).toBe(18);
    expect(r.breakdown.longestWalk.points).toBeCloseTo((18 / 25) * WEIGHTS.longestWalk, 2);
  });

  it('ignores activities before the current week, month, and 30-day window', () => {
    const activities = [
      // last Sunday (before this week's Monday) — excluded from weekly distance
      // (June, so elevation must be 0 to isolate the monthly-elevation assertion)
      act({ activity_date: '2025-06-08', distance_km: 30, elevation_gain_m: 0 }),
      // more than 30 days ago — excluded from consistency
      act({ activity_date: '2025-05-11', distance_km: 30, elevation_gain_m: 500 }),
      // last month (May 31) — inside the 30-day window but outside current month
      act({ activity_date: '2025-05-31', distance_km: 30, elevation_gain_m: 500 }),
      // active day, current week, no distance/elevation
      act({ activity_date: '2025-06-09', distance_km: 0 }),
    ];
    const r = computeReadinessScore(activities, DEFAULTS, NOW);
    expect(r.breakdown.distance.points).toBe(0);
    expect(r.breakdown.elevation.monthlyElevationM).toBe(0);
    expect(r.breakdown.elevation.points).toBe(0);
    expect(r.breakdown.consistency.activeDays).toBe(3); // 2025-05-31, 2025-06-08, 2025-06-09
  });

  it('is non-decreasing when a walk is added to the current week', () => {
    const before = computeReadinessScore(
      [act({ activity_date: '2025-06-10', distance_km: 10 })],
      DEFAULTS,
      NOW
    );
    const after = computeReadinessScore(
      [
        act({ activity_date: '2025-06-10', distance_km: 10 }),
        act({ activity_date: '2025-06-11', distance_km: 5 }),
      ],
      DEFAULTS,
      NOW
    );
    expect(after.score).toBeGreaterThanOrEqual(before.score);
  });

  it('handles malformed rows without throwing', () => {
    const r = computeReadinessScore(
      [null, {}, { activity_date: 'garbage', distance_km: 5 }, act()],
      DEFAULTS,
      NOW
    );
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});

describe('readinessLabel boundaries', () => {
  it('labels 0 and 39.9 as "Building base"', () => {
    expect(readinessLabel(0)).toBe('Building base');
    expect(readinessLabel(39.9)).toBe('Building base');
  });
  it('labels 40 and 74.9 as "On track"', () => {
    expect(readinessLabel(40)).toBe('On track');
    expect(readinessLabel(74.9)).toBe('On track');
  });
  it('labels 75 and 100 as "Camino ready"', () => {
    expect(readinessLabel(75)).toBe('Camino ready');
    expect(readinessLabel(100)).toBe('Camino ready');
  });
});
