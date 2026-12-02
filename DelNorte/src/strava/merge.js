/**
 * Strava Integration - Merge Module
 *
 * Pure function that combines manually logged activities with Strava-imported
 * activities into a single unified list sorted by date descending.
 *
 * Manual rows get  source='manual', editable=true.
 * Imported rows get source='strava',  editable=false.
 *
 * Requirements: 2.6, 2.7, 4.4
 */

// Display/presentation fields copied verbatim from raw rows into the
// unified shape (Req 4.3/4.4: the SPA renders these). Never includes
// user_id, strava_activity_id, or tokens.
const MANUAL_DISPLAY_FIELDS = [
  'travelers',
  'wore_camino_boots',
  'stretched_after',
  'conversation_test',
  'notes',
];
const IMPORTED_DISPLAY_FIELDS = ['travelers'];

function pickDisplayFields(row, fields) {
  const out = {};
  for (const f of fields) {
    if (row[f] !== undefined) out[f] = row[f];
  }
  return out;
}

/**
 * Project a manual `activities` row into the unified activity shape.
 *
 * @param {object} row  A row from the `activities` table.
 * @returns {object}    Unified activity object.
 */
export function toUnifiedManual(row) {
  return {
    ...pickDisplayFields(row, MANUAL_DISPLAY_FIELDS),
    id: row.id,
    source: 'manual',
    activity_type: row.activity_type,
    activity_date: row.activity_date,
    name: row.notes ?? null,
    distance_km: row.distance_km != null ? Number(row.distance_km) : null,
    duration_min: row.duration_min,
    elevation_gain_m: row.elevation_gain_m ?? 0,
    editable: true,
  };
}

/**
 * Project an `imported_activities` row into the unified activity shape.
 *
 * The `id` is prefixed with `st-` so it can never collide with a UUID from
 * the manual `activities` table (Req 2.3 / design unified-shape note).
 *
 * @param {object} row  A row from the `imported_activities` table.
 * @returns {object}    Unified activity object.
 */
export function toUnifiedImported(row) {
  return {
    ...pickDisplayFields(row, IMPORTED_DISPLAY_FIELDS),
    id: `st-${row.strava_activity_id}`,
    source: 'strava',
    activity_type: row.activity_type,
    activity_date: row.start_date,
    name: row.activity_name ?? null,
    distance_km: row.distance_meters != null ? Number(row.distance_meters) / 1000 : null,
    duration_min: row.moving_time_seconds != null ? Math.round(Number(row.moving_time_seconds) / 60) : null,
    elevation_gain_m: row.elevation_gain != null ? Number(row.elevation_gain) : 0,
    editable: false,
  };
}

/**
 * Merge manual and imported activities into a single unified list.
 *
 * The result is an additive union — every row from both inputs appears
 * exactly once — sorted by activity_date descending (most recent first).
 * Rows with the same date retain stable relative order (manual before
 * imported for equal dates).
 *
 * Manual rows are projected via {@link toUnifiedManual};
 * imported rows via {@link toUnifiedImported}.
 *
 * @param {object[]} manual    Rows from the `activities` table (may be empty).
 * @param {object[]} imported  Rows from the `imported_activities` table (may be empty).
 * @returns {object[]}         Unified, sorted activity list.
 *
 * Requirements: 2.6, 2.7, 4.4
 */
export function mergeActivities(manual = [], imported = []) {
  const manualUnified = manual.map(toUnifiedManual);
  const importedUnified = imported.map(toUnifiedImported);

  const all = [...manualUnified, ...importedUnified];

  // Sort descending by activity_date; stable sort preserves insertion order
  // for ties (manual rows before imported rows with the same date).
  all.sort((a, b) => {
    const da = a.activity_date ?? '';
    const db = b.activity_date ?? '';
    if (da < db) return 1;
    if (da > db) return -1;
    return 0;
  });

  return all;
}
