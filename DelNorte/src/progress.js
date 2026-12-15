/**
 * DelNorte Phase-Based Training Progress Module
 *
 * Pure ES module — no I/O, no side effects.
 * All date arithmetic uses plain JS Date objects.
 *
 * Primary exports (design-doc canonical names):
 *   calculatePhaseProgress(activities, phaseConfig, today) → PhaseResult
 *   calculateProgrammeProgress(activities, phases, today)  → ProgrammeResult
 *
 * Convenience aliases expected by the Worker layer:
 *   computePhaseProgress(phase, activities, now)           → same as calculatePhaseProgress
 *   computeOverallProgress(allPhases, activitiesByTraveller, now) → per-traveller map
 *   computeKudosSummary(activities)                        → kudos counts
 *   classifyActivities(activities)                         → { walkingActivities, kudosActivities }
 */

// ---------------------------------------------------------------------------
// Internal constants
// ---------------------------------------------------------------------------

const WALK_TYPES = new Set(['walk', 'hike']);
const KNOWN_KUDOS_TYPES = new Set(['pilates', 'cycle', 'swim', 'dance', 'sauna', 'bowling']);

/**
 * Detects a lawn bowls activity, either typed directly as 'bowling' or stored
 * under the legacy encoding (activity_type 'hike' with a 'Lawn Bowls' note
 * marker) used before migration 003 backfilled the rows.
 *
 * @param {object} a
 * @returns {boolean}
 */
export function isBowlingActivity(a) {
  if (a.activity_type === 'bowling') return true;
  return (
    a.activity_type === 'hike' &&
    typeof a.notes === 'string' &&
    a.notes.includes('Lawn Bowls')
  );
}

// ---------------------------------------------------------------------------
// Calendar helpers
// ---------------------------------------------------------------------------

/**
 * Returns a new Date representing midnight UTC on the given date string or
 * Date object.  Using UTC noon avoids DST-induced off-by-one errors.
 * @param {string|Date} d
 * @returns {Date}
 */
function toDay(d) {
  if (d instanceof Date) {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  // Accepts 'YYYY-MM-DD' strings directly
  const parts = String(d).slice(0, 10).split('-');
  return new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
}

/**
 * Adds `n` whole days to a UTC day Date.
 * @param {Date} date
 * @param {number} n
 * @returns {Date}
 */
function addDays(date, n) {
  return new Date(date.getTime() + n * 86_400_000);
}

/**
 * Returns the Monday (UTC) of the ISO week containing `date`.
 * @param {Date} date
 * @returns {Date}
 */
function getMonday(date) {
  const d = toDay(date);
  const dow = d.getUTCDay(); // 0=Sun … 6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(d, diff);
}

// ---------------------------------------------------------------------------
// Phase calendar helpers (exported for tests)
// ---------------------------------------------------------------------------

/**
 * Returns every ISO week (Monday … Sunday) that *starts* within [phaseStart, phaseEnd].
 *
 * "Starts within" means the Monday of the week is >= phaseStart and <= phaseEnd.
 * This matches the design doc requirement: "A week is 'within the phase' if its
 * Monday falls on or after the phase start and its Monday falls before or on the
 * phase end."
 *
 * @param {Date} phaseStart
 * @param {Date} phaseEnd
 * @returns {{ weekStart: Date, weekEnd: Date }[]}
 */
export function getWeeksInPhase(phaseStart, phaseEnd) {
  const start = toDay(phaseStart);
  const end = toDay(phaseEnd);
  const weeks = [];

  let monday = getMonday(start);
  // If the first Monday is before the phase start, advance one week
  if (monday < start) {
    monday = addDays(monday, 7);
  }

  while (monday <= end) {
    weeks.push({
      weekStart: monday,
      weekEnd: addDays(monday, 6),
    });
    monday = addDays(monday, 7);
  }
  return weeks;
}

/**
 * Groups calendar weeks into consecutive pairs (bi-weekly periods).
 * An odd trailing week forms its own period.
 *
 * @param {Date} phaseStart
 * @param {Date} phaseEnd
 * @returns {{ start: Date, end: Date }[]}
 */
export function getBiweeklyPeriods(phaseStart, phaseEnd) {
  const weeks = getWeeksInPhase(phaseStart, phaseEnd);
  const periods = [];
  for (let i = 0; i < weeks.length; i += 2) {
    const w1 = weeks[i];
    const w2 = weeks[i + 1];
    periods.push({
      start: w1.weekStart,
      end: w2 ? w2.weekEnd : w1.weekEnd,
    });
  }
  return periods;
}

/**
 * Returns the distinct calendar months that overlap the phase date range.
 * "Overlaps" means the month contains at least one day in [phaseStart, phaseEnd].
 *
 * @param {Date} phaseStart
 * @param {Date} phaseEnd
 * @returns {{ year: number, month: number }[]}  month is 0-based (0=Jan … 11=Dec)
 */
export function getMonthsInPhase(phaseStart, phaseEnd) {
  const start = toDay(phaseStart);
  const end = toDay(phaseEnd);
  const months = [];
  let y = start.getUTCFullYear();
  let m = start.getUTCMonth();
  while (true) {
    months.push({ year: y, month: m });
    m++;
    if (m > 11) { m = 0; y++; }
    // Stop once we have passed the phase end month
    if (y > end.getUTCFullYear() || (y === end.getUTCFullYear() && m > end.getUTCMonth())) {
      break;
    }
  }
  return months;
}

/**
 * Returns the first day of the 10-day taper window (Phase 3).
 * The taper is the last 10 calendar days inclusive, so taperStart = phaseEnd - 9 days.
 *
 * @param {Date} phaseEnd
 * @returns {Date}
 */
export function getTaperStart(phaseEnd) {
  return addDays(toDay(phaseEnd), -9);
}

/**
 * Finds all consecutive-day running sessions of 2+ days.
 *
 * @param {Date[]} walkDates – raw dates (may include duplicates, may be unsorted)
 * @returns {Date[][]} – array of sessions, each session is an array of unique Date objects
 */
export function findConsecutiveDaySessions(walkDates) {
  if (!walkDates || walkDates.length === 0) return [];

  // 1. Deduplicate by UTC date string, then sort ascending
  const unique = Array.from(
    new Map(walkDates.map(d => [toDay(d).getTime(), toDay(d)])).values()
  ).sort((a, b) => a - b);

  if (unique.length === 0) return [];

  const sessions = [];
  let run = [unique[0]];

  for (let i = 1; i < unique.length; i++) {
    const prev = unique[i - 1];
    const curr = unique[i];
    // Adjacent days are exactly 86 400 000 ms apart
    if (curr.getTime() - prev.getTime() === 86_400_000) {
      run.push(curr);
    } else {
      if (run.length >= 2) sessions.push(run);
      run = [curr];
    }
  }
  if (run.length >= 2) sessions.push(run);

  return sessions;
}

// ---------------------------------------------------------------------------
// Activity classification helpers
// ---------------------------------------------------------------------------

/**
 * Splits an activities array into walking and kudos buckets.
 *
 * Walking: activity_type IN ('walk', 'hike'), excluding lawn bowls
 *          (including legacy 'hike' + 'Lawn Bowls' note rows).
 * Kudos:   everything else.
 *
 * @param {object[]} activities
 * @returns {{ walkingActivities: object[], kudosActivities: object[] }}
 */
export function classifyActivities(activities) {
  const walkingActivities = [];
  const kudosActivities = [];
  for (const a of activities) {
    if (WALK_TYPES.has(a.activity_type) && !isBowlingActivity(a)) {
      walkingActivities.push(a);
    } else {
      kudosActivities.push(a);
    }
  }
  return { walkingActivities, kudosActivities };
}

/**
 * Returns a count of each kudos activity type for the given activities.
 * "other" accumulates any non-walk type not in the known kudos list.
 * Lawn bowls rows (direct 'bowling' or legacy 'hike' + 'Lawn Bowls' note)
 * count as 'bowling' so they surface before the migration backfill runs.
 *
 * @param {object[]} activities
 * @returns {{ pilates: number, cycle: number, swim: number, dance: number, sauna: number, bowling: number, other: number }}
 */
export function computeKudosSummary(activities) {
  const summary = { pilates: 0, cycle: 0, swim: 0, dance: 0, sauna: 0, bowling: 0, other: 0 };
  for (const a of activities) {
    if (isBowlingActivity(a)) {
      summary.bowling++;
      continue;
    }
    if (WALK_TYPES.has(a.activity_type)) continue; // skip walking activities
    const t = a.activity_type;
    if (KNOWN_KUDOS_TYPES.has(t)) {
      summary[t]++;
    } else {
      summary.other++;
    }
  }
  return summary;
}

// ---------------------------------------------------------------------------
// Safe numeric helpers
// ---------------------------------------------------------------------------

/** Parses a distance value, treating null/undefined/NaN as 0. */
function km(val) {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

/** Treats null/undefined as false. */
function bool(val) {
  return val === true || val === 1;
}

/** Clamps a number to [0, 100]. */
function clamp100(n) {
  return Math.min(100, Math.max(0, n));
}

/** Computes integer percentage, clamped to [0, 100]. Returns 0 when target is 0. */
function pct(completed, target) {
  if (target === 0) return 0;
  return clamp100(Math.round((completed / target) * 100));
}

// ---------------------------------------------------------------------------
// Phase 1 – Foundation
// ---------------------------------------------------------------------------

/**
 * Goal 1a: weeks where cumulative walk km >= 10.5
 * Goal 1b: walks with distance_km > 5  (informational — excluded from achievement)
 * Goal 1c: bi-weekly periods containing a walk of >= 10 km
 * Goal 1d: weeks with >= 2 walk activities
 *
 * Phase 1 achievement = (1a + 1c + 1d) / (target_1a + target_1c + target_1d)
 */
function calcPhase1(walks, phaseStart, phaseEnd) {
  const weeks = getWeeksInPhase(phaseStart, phaseEnd);
  const biweekly = getBiweeklyPeriods(phaseStart, phaseEnd);

  // Goal 1a
  let comp1a = 0;
  for (const { weekStart, weekEnd } of weeks) {
    const total = walks
      .filter(w => {
        const d = toDay(w.activity_date);
        return d >= weekStart && d <= weekEnd;
      })
      .reduce((sum, w) => sum + km(w.distance_km), 0);
    if (total >= 10.5) comp1a++;
  }

  // Goal 1b (informational — just count, no fixed quota)
  const comp1b = walks.filter(w => km(w.distance_km) > 5).length;

  // Goal 1c
  let comp1c = 0;
  for (const { start, end } of biweekly) {
    const hasLong = walks.some(w => {
      const d = toDay(w.activity_date);
      return d >= start && d <= end && km(w.distance_km) >= 10;
    });
    if (hasLong) comp1c++;
  }

  // Goal 1d
  let comp1d = 0;
  for (const { weekStart, weekEnd } of weeks) {
    const count = walks.filter(w => {
      const d = toDay(w.activity_date);
      return d >= weekStart && d <= weekEnd;
    }).length;
    if (count >= 2) comp1d++;
  }

  const target1a = weeks.length;
  const target1c = biweekly.length;
  const target1d = weeks.length;

  const totalCompleted = comp1a + comp1c + comp1d;
  const totalTarget = target1a + target1c + target1d;

  return {
    goals: [
      { goalId: '1a', label: 'Weekly distance ≥ 10.5 km',   completed: comp1a, target: target1a, pct: pct(comp1a, target1a) },
      { goalId: '1b', label: 'Walks > 5 km (informational)', completed: comp1b, target: null,    pct: null, informational: true },
      { goalId: '1c', label: 'Long walk (≥ 10 km) every 2nd week', completed: comp1c, target: target1c, pct: pct(comp1c, target1c) },
      { goalId: '1d', label: 'At least 2 walks per week',   completed: comp1d, target: target1d, pct: pct(comp1d, target1d) },
    ],
    totalCompleted,
    totalTarget,
  };
}

// ---------------------------------------------------------------------------
// Phase 2 – Expansion
// ---------------------------------------------------------------------------

/**
 * Goal 2a: weeks where cumulative walk km >= 20
 * Goal 2b: weeks containing a walk of >= 10 km
 * Goal 2c: weeks containing a walk with is_hill_walk = true
 * Goal 2d: months containing a walk with is_full_gear_walk = true
 *
 * Phase 2 achievement = (2a + 2b + 2c + 2d) / (target_2a + target_2b + target_2c + target_2d)
 */
function calcPhase2(walks, phaseStart, phaseEnd) {
  const weeks = getWeeksInPhase(phaseStart, phaseEnd);
  const months = getMonthsInPhase(phaseStart, phaseEnd);

  let comp2a = 0, comp2b = 0, comp2c = 0;
  for (const { weekStart, weekEnd } of weeks) {
    const inWeek = walks.filter(w => {
      const d = toDay(w.activity_date);
      return d >= weekStart && d <= weekEnd;
    });
    const totalKm = inWeek.reduce((sum, w) => sum + km(w.distance_km), 0);
    if (totalKm >= 20) comp2a++;
    if (inWeek.some(w => km(w.distance_km) >= 10)) comp2b++;
    if (inWeek.some(w => bool(w.is_hill_walk))) comp2c++;
  }

  let comp2d = 0;
  for (const { year, month } of months) {
    const hasGear = walks.some(w => {
      const d = toDay(w.activity_date);
      return d.getUTCFullYear() === year && d.getUTCMonth() === month && bool(w.is_full_gear_walk);
    });
    if (hasGear) comp2d++;
  }

  const target2a = weeks.length;
  const target2b = weeks.length;
  const target2c = weeks.length;
  const target2d = months.length;

  const totalCompleted = comp2a + comp2b + comp2c + comp2d;
  const totalTarget = target2a + target2b + target2c + target2d;

  return {
    goals: [
      { goalId: '2a', label: 'Weekly distance ≥ 20 km',          completed: comp2a, target: target2a, pct: pct(comp2a, target2a) },
      { goalId: '2b', label: '10 km+ walk every week',            completed: comp2b, target: target2b, pct: pct(comp2b, target2b) },
      { goalId: '2c', label: 'Hill walk every week',              completed: comp2c, target: target2c, pct: pct(comp2c, target2c) },
      { goalId: '2d', label: 'Full-gear walk every month',        completed: comp2d, target: target2d, pct: pct(comp2d, target2d) },
    ],
    totalCompleted,
    totalTarget,
  };
}

// ---------------------------------------------------------------------------
// Phase 3 – Trek Readiness
// ---------------------------------------------------------------------------

/**
 * Taper exclusion: bi-weekly periods whose start >= taperStart are excluded.
 *
 * Goal 3a: non-taper bi-weekly periods containing a consecutive-day session
 * Goal 3b: individual walking days within consecutive sessions where total km > 10
 * Goal 3c: full-gear (is_full_gear_walk) days within consecutive sessions;
 *          target = sessions × 3
 *
 * Phase 3 achievement = (3a + 3b + 3c) / (target_3a + target_3b + target_3c)
 */
function calcPhase3(walks, phaseStart, phaseEnd) {
  const taperStart = getTaperStart(phaseEnd);

  // Bi-weekly periods excluding those starting in the taper window
  const allBiweekly = getBiweeklyPeriods(phaseStart, phaseEnd);
  const biweekly = allBiweekly.filter(p => p.start < taperStart);

  // Build a map: date string → array of walks on that day
  const walksByDay = new Map();
  for (const w of walks) {
    const d = toDay(w.activity_date);
    if (d >= taperStart) continue; // taper days excluded
    const key = d.getTime();
    if (!walksByDay.has(key)) walksByDay.set(key, []);
    walksByDay.get(key).push(w);
  }
  const walkDates = Array.from(walksByDay.keys()).map(t => new Date(t));

  // All consecutive sessions across the non-taper phase
  const allSessions = findConsecutiveDaySessions(walkDates);

  // --- Goal 3a ---
  // For each non-taper bi-weekly period: does it contain at least one consecutive session?
  let comp3a = 0;
  for (const { start, end } of biweekly) {
    const hasSession = allSessions.some(session =>
      session.some(day => day >= start && day <= end)
    );
    if (hasSession) comp3a++;
  }
  const target3a = biweekly.length;

  // --- Goal 3b & 3c ---
  // Collect all consecutive sessions that fall in the non-taper phase entirely
  // (sessions may span across periods, so we consider all sessions that have
  //  at least one day in a non-taper bi-weekly period)
  const nonTaperEnd = addDays(taperStart, -1);
  const relevantSessions = allSessions.filter(session =>
    session.some(day => day <= nonTaperEnd)
  );

  let comp3b = 0;
  let target3b = 0;
  let comp3c = 0;

  for (const session of relevantSessions) {
    // Only use days that are not in the taper window
    const nonTaperDays = session.filter(day => day < taperStart);
    for (const day of nonTaperDays) {
      const dayWalks = walksByDay.get(day.getTime()) || [];
      const dayKm = dayWalks.reduce((sum, w) => sum + km(w.distance_km), 0);
      target3b++;
      if (dayKm > 10) comp3b++;
      // Count full-gear walks on this day
      comp3c += dayWalks.filter(w => bool(w.is_full_gear_walk)).length;
    }
  }
  const target3c = relevantSessions.length * 3;

  const totalCompleted = comp3a + comp3b + comp3c;
  const totalTarget = target3a + target3b + target3c;

  return {
    goals: [
      { goalId: '3a', label: 'Consecutive-day pair every 2nd week', completed: comp3a, target: target3a, pct: pct(comp3a, target3a) },
      { goalId: '3b', label: 'Each consecutive day > 10 km',        completed: comp3b, target: target3b, pct: pct(comp3b, target3b) },
      { goalId: '3c', label: 'Full-gear days in consecutive sessions', completed: comp3c, target: target3c, pct: pct(comp3c, target3c) },
    ],
    totalCompleted,
    totalTarget,
  };
}

// ---------------------------------------------------------------------------
// Public API: calculatePhaseProgress
// ---------------------------------------------------------------------------

/**
 * Calculates phase progress for a single traveller in a single phase.
 *
 * @param {object[]} activities – ALL activities for ONE traveller (pre-filtered by caller)
 * @param {{ id: string, start: Date|string, end: Date|string }} phaseConfig
 * @param {Date} today – injectable current date for testability
 * @returns {PhaseResult}
 *
 * PhaseResult {
 *   phaseId:        string,
 *   achieved:       number,  // 0–100
 *   goals:          GoalResult[],
 *   completedGoals: number,
 *   totalGoals:     number,
 *   kudosSummary:   object
 * }
 */
export function calculatePhaseProgress(activities, phaseConfig, today) {
  const now = today instanceof Date ? today : new Date(today);
  const phaseStart = toDay(phaseConfig.start);
  const phaseEnd = toDay(phaseConfig.end);

  // Phase not yet started → zero result with full planned targets
  if (toDay(now) < phaseStart) {
    const placeholder = buildZeroResult(phaseConfig, phaseStart, phaseEnd);
    return placeholder;
  }

  // Clamp today to the phase end so future-phase calculations don't overshoot
  // (but do not clamp phaseEnd itself — always use the full phase for targets)
  const { walkingActivities, kudosActivities } = classifyActivities(activities);

  // Filter walking activities to those within the phase date range
  const walks = walkingActivities.filter(w => {
    const d = toDay(w.activity_date);
    return d >= phaseStart && d <= phaseEnd;
  });

  let result;
  if (phaseConfig.id === 'foundation') {
    result = calcPhase1(walks, phaseStart, phaseEnd);
  } else if (phaseConfig.id === 'expansion') {
    result = calcPhase2(walks, phaseStart, phaseEnd);
  } else if (phaseConfig.id === 'trek-readiness') {
    result = calcPhase3(walks, phaseStart, phaseEnd);
  } else {
    // Unknown phase – return zero
    result = { goals: [], totalCompleted: 0, totalTarget: 0 };
  }

  const achievedPct = pct(result.totalCompleted, result.totalTarget);

  // Kudos summary for activities in this phase's date range
  const phaseKudos = kudosActivities.filter(a => {
    const d = toDay(a.activity_date);
    return d >= phaseStart && d <= phaseEnd;
  });
  const kudosSummary = computeKudosSummary(phaseKudos);

  return {
    phaseId: phaseConfig.id,
    achieved: achievedPct,
    goals: result.goals,
    completedGoals: result.totalCompleted,
    totalGoals: result.totalTarget,
    kudosSummary,
  };
}

/**
 * Builds a zero-achievement result for a phase that hasn't started yet.
 * Targets are computed from the phase calendar so the UI can show "0 / N".
 */
function buildZeroResult(phaseConfig, phaseStart, phaseEnd) {
  let goals = [];
  let totalTarget = 0;

  if (phaseConfig.id === 'foundation') {
    const weeks = getWeeksInPhase(phaseStart, phaseEnd);
    const biweekly = getBiweeklyPeriods(phaseStart, phaseEnd);
    goals = [
      { goalId: '1a', label: 'Weekly distance ≥ 10.5 km',  completed: 0, target: weeks.length,     pct: 0 },
      { goalId: '1b', label: 'Walks > 5 km (informational)',     completed: 0, target: null,              pct: null, informational: true },
      { goalId: '1c', label: 'Long walk (≥ 10 km) every 2nd week', completed: 0, target: biweekly.length, pct: 0 },
      { goalId: '1d', label: 'At least 2 walks per week',        completed: 0, target: weeks.length,     pct: 0 },
    ];
    totalTarget = weeks.length + biweekly.length + weeks.length;
  } else if (phaseConfig.id === 'expansion') {
    const weeks = getWeeksInPhase(phaseStart, phaseEnd);
    const months = getMonthsInPhase(phaseStart, phaseEnd);
    goals = [
      { goalId: '2a', label: 'Weekly distance ≥ 20 km',   completed: 0, target: weeks.length,  pct: 0 },
      { goalId: '2b', label: '10 km+ walk every week',     completed: 0, target: weeks.length,  pct: 0 },
      { goalId: '2c', label: 'Hill walk every week',       completed: 0, target: weeks.length,  pct: 0 },
      { goalId: '2d', label: 'Full-gear walk every month', completed: 0, target: months.length, pct: 0 },
    ];
    totalTarget = weeks.length * 3 + months.length;
  } else if (phaseConfig.id === 'trek-readiness') {
    const taperStart = getTaperStart(phaseEnd);
    const allBiweekly = getBiweeklyPeriods(phaseStart, phaseEnd);
    const biweekly = allBiweekly.filter(p => p.start < taperStart);
    goals = [
      { goalId: '3a', label: 'Consecutive-day pair every 2nd week',   completed: 0, target: biweekly.length, pct: 0 },
      { goalId: '3b', label: 'Each consecutive day > 10 km',          completed: 0, target: 0,               pct: 0 },
      { goalId: '3c', label: 'Full-gear days in consecutive sessions', completed: 0, target: 0,               pct: 0 },
    ];
    totalTarget = biweekly.length; // 3b and 3c targets depend on actual sessions; 0 for future phase
  }

  return {
    phaseId: phaseConfig.id,
    achieved: 0,
    goals,
    completedGoals: 0,
    totalGoals: totalTarget,
    kudosSummary: { pilates: 0, cycle: 0, swim: 0, dance: 0, sauna: 0, bowling: 0, other: 0 },
  };
}

// ---------------------------------------------------------------------------
// Public API: calculateProgrammeProgress
// ---------------------------------------------------------------------------

/**
 * Aggregates phase results across all phases for a single traveller.
 *
 * Programme achievement = sum(all completed occurrences across all phases)
 *                        / sum(all target occurrences across all phases) × 100
 *
 * Future phases contribute their planned targets to the denominator with 0 to
 * the numerator.
 *
 * @param {object[]} activities – ALL activities for ONE traveller
 * @param {object[]} phases     – the TRAINING_PHASES array (all 3 phases)
 * @param {Date}     today
 * @returns {ProgrammeResult}
 *
 * ProgrammeResult {
 *   achieved: number,     // 0–100
 *   phases:   PhaseResult[]
 * }
 */
export function calculateProgrammeProgress(activities, phases, today) {
  const phaseResults = phases.map(p => calculatePhaseProgress(activities, p, today));

  let totalCompleted = 0;
  let totalTarget = 0;
  for (const r of phaseResults) {
    totalCompleted += r.completedGoals;
    totalTarget += r.totalGoals;
  }

  return {
    achieved: pct(totalCompleted, totalTarget),
    phases: phaseResults,
  };
}

// ---------------------------------------------------------------------------
// Convenience aliases expected by the Worker layer (task-prompt names)
// ---------------------------------------------------------------------------

/**
 * Alias for calculatePhaseProgress with argument order matching the Worker.
 *
 * @param {{ id: string, start: Date|string, end: Date|string }} phase
 * @param {object[]} activities – pre-filtered to ONE traveller
 * @param {Date} now
 */
export function computePhaseProgress(phase, activities, now) {
  return calculatePhaseProgress(activities, phase, now);
}

/**
 * Computes per-traveller overall programme achievement.
 *
 * @param {object[]} allPhases – the TRAINING_PHASES array
 * @param {Map<string, object[]>|object} activitiesByTraveller
 *        Either a Map<travellerId, activity[]> or a plain object { [id]: activity[] }
 * @param {Date} now
 * @returns {Map<string, number>} – traveller ID → overall achievement %
 */
export function computeOverallProgress(allPhases, activitiesByTraveller, now) {
  const result = new Map();
  const entries =
    activitiesByTraveller instanceof Map
      ? activitiesByTraveller.entries()
      : Object.entries(activitiesByTraveller);

  for (const [travellerId, activities] of entries) {
    const prog = calculateProgrammeProgress(activities, allPhases, now);
    result.set(travellerId, prog.achieved);
  }
  return result;
}
