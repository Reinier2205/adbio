import { describe, it, expect } from 'vitest';
import { mapStravaActivity, toUnifiedActivity, filterBySport } from '../../src/strava/mapping.js';

const stravaWalk = {
  id: 1234567890,
  name: 'Morning Walk',
  distance: 5432.1,
  moving_time: 3600,
  total_elevation_gain: 120.5,
  start_date: '2025-06-15T09:14:32Z',
  sport_type: 'Walk',
};

const userId = '6f1a2b3c-0000-4000-8000-000000000001';
const NOW = Date.parse('2025-06-20T12:00:00Z');

describe('mapStravaActivity (Req 2.3, 2.5)', () => {
  it('maps every field per the requirement table', () => {
    const row = mapStravaActivity(stravaWalk, userId, NOW);
    expect(row).toMatchObject({
      user_id: userId,
      strava_activity_id: 1234567890,
      activity_name: 'Morning Walk',
      distance_meters: 5432.1,
      moving_time_seconds: 3600,
      elevation_gain: 120.5,
      start_date: '2025-06-15',
      activity_type: 'walk',
      source: 'strava',
      imported_at: '2025-06-20T12:00:00.000Z',
    });
  });

  it('maps Hike to hike and unknown sport types to other', () => {
    const row = mapStravaActivity({ ...stravaWalk, sport_type: 'Hike' }, userId, NOW);
    expect(row.activity_type).toBe('hike');

    const row2 = mapStravaActivity({ ...stravaWalk, sport_type: 'Kayak' }, userId, NOW);
    expect(row2.activity_type).toBe('other');
  });

  it('rejects missing id, negative distance, and non-positive moving_time', () => {
    expect(() => mapStravaActivity({ distance: 1, moving_time: 1 }, userId, NOW)).toThrow();
    expect(() =>
      mapStravaActivity({ ...stravaWalk, distance: -5 }, userId, NOW)
    ).toThrow(RangeError);
    expect(() =>
      mapStravaActivity({ ...stravaWalk, moving_time: 0 }, userId, NOW)
    ).toThrow(RangeError);
  });
});

describe('toUnifiedActivity', () => {
  it('projects distance and duration with the defined conversions', () => {
    const row = mapStravaActivity(stravaWalk, userId, NOW);
    const unified = toUnifiedActivity(row);
    expect(unified).toMatchObject({
      id: 'st-1234567890',
      source: 'strava',
      activity_type: 'walk',
      activity_date: '2025-06-15',
      name: 'Morning Walk',
      distance_km: 5.43, // 5432.1 / 1000, 2 dp
      duration_min: 60,  // round(3600 / 60)
      elevation_gain_m: 120.5,
      editable: false,
    });
  });

  it('rounds duration to the nearest minute', () => {
    const unified = toUnifiedActivity({
      strava_activity_id: 1,
      activity_name: 'x',
      activity_type: 'walk',
      distance_meters: 1000,
      moving_time_seconds: 149,
      elevation_gain: 0,
      start_date: '2025-06-15',
    });
    expect(unified.duration_min).toBe(2); // 2.483 -> 2? no: 149/60 = 2.483, round = 2
  });

  it('rounds 2.5-minute durations up', () => {
    const unified = toUnifiedActivity({
      strava_activity_id: 1,
      activity_name: 'x',
      activity_type: 'walk',
      distance_meters: 1000,
      moving_time_seconds: 150,
      elevation_gain: 0,
      start_date: '2025-06-15',
    });
    expect(unified.duration_min).toBe(3); // 2.5 -> 3
  });
});

describe('filterBySport (Req 2.2)', () => {
  it('always keeps Walk and Hike regardless of configuration', () => {
    const activities = [
      { sport_type: 'Walk' },
      { sport_type: 'Hike' },
      { sport_type: 'Run' },
      { sport_type: 'Ride' },
    ];
    expect(filterBySport(activities, [])).toEqual([
      { sport_type: 'Walk' },
      { sport_type: 'Hike' },
    ]);
  });

  it('keeps configured optional sports', () => {
    const activities = [
      { sport_type: 'Walk' },
      { sport_type: 'Run' },
      { sport_type: 'Ride' },
    ];
    const kept = filterBySport(activities, ['Walk', 'Hike', 'Run']);
    expect(kept.map((a) => a.sport_type)).toEqual(['Walk', 'Run']);
  });

  it('drops unconfigured optional sports', () => {
    const kept = filterBySport([{ sport_type: 'Gym' }], ['Run']);
    expect(kept).toEqual([]);
  });
});
