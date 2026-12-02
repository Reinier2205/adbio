import { describe, it, expect } from 'vitest';
import { mergeActivities, toUnifiedManual, toUnifiedImported } from '../src/strava/merge.js';

describe('mergeActivities', () => {
  const manualRow = {
    id: 'u1',
    user_id: 'user-1',
    activity_type: 'walk',
    distance_km: '12.50',
    duration_min: 180,
    elevation_gain_m: 250,
    activity_date: '2027-01-10',
    notes: 'Long coastal walk',
  };
  const importedRow = {
    id: 'row-1',
    user_id: 'user-1',
    strava_activity_id: 123456,
    activity_name: 'Morning Hike',
    activity_type: 'hike',
    distance_meters: '8250.00',
    moving_time_seconds: 7200,
    elevation_gain: '450.00',
    start_date: '2027-01-15',
    source: 'strava',
  };

  it('returns an additive union of both sources (Req 2.6, 2.7)', () => {
    const merged = mergeActivities([manualRow], [importedRow]);
    expect(merged).toHaveLength(2);
    expect(merged.map((a) => a.source).sort()).toEqual(['manual', 'strava']);
  });

  it('sorts by activity_date descending', () => {
    const merged = mergeActivities([manualRow], [importedRow]);
    expect(merged[0].activity_date).toBe('2027-01-15');
    expect(merged[1].activity_date).toBe('2027-01-10');
  });

  it('projects manual rows with source manual and editable true', () => {
    const [m] = mergeActivities([manualRow], []);
    expect(m.id).toBe('u1');
    expect(m.source).toBe('manual');
    expect(m.editable).toBe(true);
    expect(m.distance_km).toBe(12.5);
    expect(m.name).toBe('Long coastal walk');
  });

  it('projects imported rows with source strava, editable false, prefixed id', () => {
    const [i] = mergeActivities([], [importedRow]);
    expect(i.id).toBe('st-123456');
    expect(i.source).toBe('strava');
    expect(i.editable).toBe(false);
    expect(i.distance_km).toBeCloseTo(8.25);
    expect(i.duration_min).toBe(120); // 7200s / 60
    expect(i.elevation_gain_m).toBe(450);
    expect(i.activity_date).toBe('2027-01-15');
  });

  it('keeps rows from both sources when dates overlap (Req 2.7, 4.4)', () => {
    const same = { ...importedRow, start_date: '2027-01-10' };
    const merged = mergeActivities([manualRow], [same]);
    expect(merged).toHaveLength(2);
    expect(merged.every((a) => a.activity_date === '2027-01-10')).toBe(true);
  });

  it('handles empty inputs', () => {
    expect(mergeActivities([], [])).toEqual([]);
    expect(mergeActivities([], [importedRow])).toHaveLength(1);
    expect(mergeActivities([manualRow], [])).toHaveLength(1);
  });

  it('handles null/missing optional fields without throwing', () => {
    const sparseManual = { id: 'u2', activity_type: 'pilates', duration_min: 45, activity_date: '2027-01-01' };
    const sparseImported = { strava_activity_id: 2, activity_type: 'walk', moving_time_seconds: 3600, start_date: '2027-01-02' };
    const merged = mergeActivities([sparseManual], [sparseImported]);
    expect(merged).toHaveLength(2);
    expect(merged[0].distance_km).toBeCloseTo(0.0, 5);
    expect(merged[1].distance_km).toBeNull();
  });

  it('unified projections never leak raw row fields', () => {
    const m = toUnifiedManual(manualRow);
    const i = toUnifiedImported(importedRow);
    expect(m).not.toHaveProperty('user_id');
    expect(i).not.toHaveProperty('user_id');
    expect(i).not.toHaveProperty('strava_activity_id');
  });
});

describe('unified rows carry SPA display fields (Req 4.3, 4.4)', () => {
  it('passes the travelers relation and manual badges through', () => {
    const manualRow = {
      id: 'u1',
      user_id: 'user-1',
      activity_type: 'walk',
      distance_km: 10,
      duration_min: 120,
      activity_date: '2027-01-10',
      travelers: { name: 'Reinier' },
      wore_camino_boots: true,
      stretched_after: false,
      conversation_test: true,
    };
    const importedRow = {
      user_id: 'user-1',
      strava_activity_id: 9,
      activity_type: 'hike',
      distance_meters: 5000,
      moving_time_seconds: 3600,
      start_date: '2027-01-12',
      travelers: { name: 'Reinier' },
    };

    const merged = mergeActivities([manualRow], [importedRow]);

    const manual = merged.find((a) => a.source === 'manual');
    expect(manual.travelers).toEqual({ name: 'Reinier' });
    expect(manual.wore_camino_boots).toBe(true);
    expect(manual.conversation_test).toBe(true);
    expect(manual).not.toHaveProperty('user_id');

    const imported = merged.find((a) => a.source === 'strava');
    expect(imported.travelers).toEqual({ name: 'Reinier' });
    expect(imported).not.toHaveProperty('user_id');
    expect(imported).not.toHaveProperty('strava_activity_id');
  });

  it('still yields an additive union when display fields are present', () => {
    const manualRow = { id: 'a', activity_type: 'walk', activity_date: '2027-01-01', travelers: { name: 'Drikkie' } };
    const importedRow = { strava_activity_id: 5, activity_type: 'walk', moving_time_seconds: 600, start_date: '2027-01-02', travelers: { name: 'Drikkie' } };
    expect(mergeActivities([manualRow], [importedRow])).toHaveLength(2);
  });
});
