# Design Document: Phase-Based Training Dashboard

## Overview

This design replaces the DelNorte overview page with a phase-centric training achievement dashboard while adding the infrastructure needed to track two new walk attributes (hill/terrain and full-gear). The change is composed of five layers:

1. **DB migration** — two new boolean columns on `activities`.
2. **Config update** — updated phase descriptions with measurable goals.
3. **Progress module** — `src/progress.js`, a pure calculation library.
4. **New API endpoint** — `GET /api/phase-progress` backed by the progress module.
5. **Frontend changes** — redesigned `overview.js`, updated `log-progress.js` and `activity-modal.js`, new client-side API method.

The stack is vanilla JS SPA + Cloudflare Worker + Supabase REST. No build step. All existing features, endpoints, and data are preserved.

---

## Architecture

```mermaid
flowchart TD
    Browser["Browser (SPA)"]
    Worker["Cloudflare Worker\nsrc/index.js"]
    Progress["Progress Module\nsrc/progress.js"]
    Supabase["Supabase REST\n(activities table)"]

    Browser -- "GET /api/phase-progress" --> Worker
    Worker --> Supabase
    Supabase -- "activities[]" --> Worker
    Worker --> Progress
    Progress -- "phaseProgress, programmeProgress" --> Worker
    Worker -- "JSON response" --> Browser

    Browser -- "POST /api/activities\n(is_hill_walk, is_full_gear_walk)" --> Worker
    Worker --> Supabase
```

The progress module is a pure function library — no I/O, no side effects. The Worker imports it for the new endpoint. The existing dashboard endpoint remains untouched.

---

## Components and Interfaces

### 1. Migration: `migrations/002_activity_tags.sql`

Adds two nullable-free boolean columns to the existing `activities` table.

```sql
ALTER TABLE activities
  ADD COLUMN is_hill_walk     BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN is_full_gear_walk BOOLEAN NOT NULL DEFAULT FALSE;
```

No indexes are needed; both columns are low-cardinality booleans used only in filtered counts.

### 2. Config: `public/scripts/config.js`

The `TRAINING_PHASES` array `id`, `name`, `start`, and `end` values must not change. Only `description` and `weeklyStructure` are updated per Requirement 2.

### 3. Progress Module: `src/progress.js`

#### Exported API

```js
// Returns PhaseResult for one traveller, one phase
export function calculatePhaseProgress(activities, phaseConfig, today)

// Returns ProgrammeResult for one traveller, all phases
export function calculateProgrammeProgress(activities, phases, today)
```

#### Types (JSDoc)

```
PhaseResult {
  phaseId:        string,
  achieved:       number,   // 0–100 percentage
  goals:          GoalResult[],
  kudosSummary:   { [activity_type]: number }
}

GoalResult {
  goalId:   string,   // e.g. "1a", "2c"
  label:    string,
  completed: number,
  target:   number,
  pct:      number    // 0–100
}

ProgrammeResult {
  achieved: number,   // 0–100 percentage
  phases:   PhaseResult[]
}
```

#### Helper: Calendar Week Buckets

ISO week boundaries are used throughout. Week starts on Monday. A week is "within the phase" if its Monday falls on or after the phase start and its Monday falls before or on the phase end.

```
function getWeeksInPhase(phaseStart, phaseEnd):
  Returns array of { weekStart: Date, weekEnd: Date }
  where weekStart is the Monday of each week that begins within the phase.
```

#### Helper: Bi-Weekly Period Buckets

```
function getBiweeklyPeriods(phaseStart, phaseEnd):
  Groups weeks into consecutive pairs: [week1+week2, week3+week4, …]
  An odd trailing week forms its own period.
  Returns array of { start: Date, end: Date }
```

#### Helper: Calendar Months in Phase

```
function getMonthsInPhase(phaseStart, phaseEnd):
  Returns array of { year, month } objects for months that overlap the phase.
```

#### Helper: Taper Exclusion (Phase 3)

```
function getTaperStart(phaseEnd):
  Returns new Date(phaseEnd - 9 days)   // 10-day taper inclusive of phaseEnd
```

For Phase 3, any week whose Monday falls on or after the taper start date is excluded from the denominator for Goals 3a, 3b, and 3c.

#### Helper: Consecutive Day Detection

```
function findConsecutiveDaySessions(walkDates):
  Input: array of Date objects (one per walk, may be unsorted, may have duplicates per day)
  Output: array of sessions, each session being an array of unique Date objects
          that form an unbroken run of 2+ calendar days.
  Algorithm:
    1. Deduplicate dates (multiple walks same day = one day).
    2. Sort ascending.
    3. Scan: if next date == current date + 1 day, extend current run.
       Otherwise, if current run >= 2 days, record it; start a new candidate.
    4. At end, if current run >= 2, record it.
```

#### Phase 1 Goal Calculations

```
Goal 1a – weekly distance (target = weeks in phase):
  For each week W: if sum(distance_km for walks in W) >= 10.5 → completed++

Goal 1b – individual walk quality (informational, no fixed quota):
  Count walks with distance_km > 5. Target shown as "N/A — informational only."
  NOT included in achievement % denominator.

Goal 1c – bi-weekly long walk (target = bi-weekly periods in phase):
  For each bi-weekly period P: if any walk in P has distance_km >= 10 → completed++

Goal 1d – walks per week (target = weeks in phase):
  For each week W: if count(walks in W) >= 2 → completed++

Phase 1 achievement % = (1a_completed + 1c_completed + 1d_completed)
                       / (1a_target + 1c_target + 1d_target) × 100
```

Note: Goal 1b is display-only (informational) and excluded from the achievement denominator to avoid penalising travellers for shorter recovery walks.

#### Phase 2 Goal Calculations

```
Goal 2a – weekly distance (target = weeks in phase):
  For each week W: if sum(distance_km for walks in W) >= 20 → completed++

Goal 2b – weekly long walk (target = weeks in phase):
  For each week W: if any walk in W has distance_km >= 10 → completed++

Goal 2c – weekly hill walk (target = weeks in phase):
  For each week W: if any walk in W has is_hill_walk = TRUE → completed++

Goal 2d – monthly full-gear walk (target = months in phase):
  For each month M: if any walk in M has is_full_gear_walk = TRUE → completed++

Phase 2 achievement % = (2a + 2b + 2c + 2d completed)
                       / (2a + 2b + 2c + 2d target) × 100
```

#### Phase 3 Goal Calculations

```
Taper exclusion:
  taperStart = phaseEnd - 9 days (last 10 days inclusive)
  Bi-weekly periods whose start date >= taperStart are excluded from all targets.
  Consecutive sessions that begin on or after taperStart are excluded.

Goal 3a – bi-weekly consecutive days (target = non-taper bi-weekly periods):
  For each bi-weekly period P (non-taper):
    sessions = findConsecutiveDaySessions(walks within P)
    if sessions.length >= 1 → completed++

Goal 3b – consecutive-day distance (target = total walking days in all consecutive sessions):
  Collect all consecutive sessions across non-taper phase.
  For each day D in each session: if walk(s) on D have sum(distance_km) > 10 → completed++
  target = sum of all walking days across all sessions (each day counted once)

Goal 3c – pack days in consecutive sessions (target = sessions × 3):
  For each consecutive session S:
    count walks in S with is_full_gear_walk = TRUE → packDays
  target = sessions.length × 3
  completed = sum of packDays across all sessions

Phase 3 achievement % = (3a + 3b + 3c completed)
                       / (3a + 3b + 3c target) × 100
```

#### Programme Achievement %

```
programmeAchieved =
  sum(achieved_occurrences for all goals across all phases)
  / sum(target_occurrences for all goals across all phases) × 100
```

Future phases contribute their full planned targets to the denominator. Future phases contribute 0 to the numerator.

### 4. New Endpoint: `GET /api/phase-progress` in `src/index.js`

```
Handler: handlePhaseProgress(env, corsHeaders)

Steps:
  1. Fetch all activities with new fields:
     SELECT * FROM activities ORDER BY activity_date ASC
     (Join travelers for name mapping if needed, or use a separate travelers fetch)
  2. Fetch all travelers to build id→name map.
  3. Group activities by user_id.
  4. For each traveller, call:
       calculatePhaseProgress(userActivities, currentPhase, today)
       calculateProgrammeProgress(userActivities, PHASES_CONFIG, today)
  5. Build kudosSummary: count by activity_type for non-walk activities in current phase.
  6. Return JSON:
     {
       currentPhase: { id, name, start, end, description },
       travellers: [
         {
           id, name,
           phaseProgress: PhaseResult,
           programmeProgress: ProgrammeResult,
           kudosSummary: { pilates: N, cycle: N, … }
         }
       ]
     }

Error handling:
  - Supabase fetch failure → 500 { error: message }
  - Empty activities for a traveller → 0% results (never error)
```

The route is added to the `switch` in `handleAPI` before the existing `default` case.

### 5. API Client: `public/scripts/api.js`

Add one method:

```js
async getPhaseProgress() {
  return this.request('/api/phase-progress');
}
```

### 6. Redesigned `public/scripts/pages/overview.js`

The page is rebuilt with five sections rendered sequentially. The existing `renderActivityTable` helper and `renderMyActivities` function are preserved; the two group-stat helper functions (`renderAllTimeTotals`, `renderWeekTable`) are removed.

#### Section A — Current Phase Hero

```
DOM structure:
  .ov-phase-hero
    .ov-phase-hero-header  (phase number badge + name + dates)
    .ov-phase-objective    (objective text)
    .ov-phase-pct          (large number: "47%")
    .ov-phase-bar          (progress bar, full-width)
    .ov-phase-status       (taper notice if applicable)
```

#### Section B — Phase Goals Table

```
DOM structure:
  .ov-goals-table (or CSS grid)
    for each GoalResult:
      .ov-goal-row
        .ov-goal-label
        .ov-goal-numbers   "X / Y"
        .ov-goal-mini-bar  (narrow progress bar)
        .ov-goal-pct       "Z%"
        .ov-goal-status    (on-track / behind indicator)
```

Pro-rated on-track threshold: `completed >= (target × elapsed_phase_fraction)`.

#### Section C — Traveller Cards

```
DOM structure:
  .ov-traveller-cards (responsive grid, 2 col on desktop, 1 col mobile)
    for each traveller:
      .ov-trav-card
        .ov-trav-name
        .ov-trav-phase-pct + .ov-trav-bar
        .ov-trav-programme-pct
        .ov-trav-goals-mini  (goal label + X/Y for each goal)
        .ov-trav-kudos       (labelled "Supporting activities", badge per type)
```

The authenticated user's card is visually highlighted (border or background accent).

#### Section D — Group Comparison

```
DOM structure:
  .ov-group-comparison
    h3: "The team"
    .ov-group-table (table or flex rows)
      for each traveller:
        name | phase% bar | overall% | "N goals remaining"
```

No ranking labels. Sorted by name (alphabetical) to avoid implied ranking by position.

#### Section E — Kudos Section (Authenticated Traveller)

```
DOM structure:
  .ov-kudos-section
    h3: "Supporting activities — this phase"
    .ov-kudos-grid
      for each kudos type with count > 0:
        .ov-kudos-chip  "Pilates ×12"
```

#### Phase Selector

A tab row or segmented control above Section A allows the user to switch between all three phases. The selected phase drives all five sections. On load, the current active phase is selected.

```
DOM structure:
  .ov-phase-tabs
    button.ov-phase-tab[data-phase-id="foundation"]   "Phase 1"
    button.ov-phase-tab[data-phase-id="expansion"]    "Phase 2"
    button.ov-phase-tab[data-phase-id="trek-readiness"] "Phase 3"
```

#### Data Flow

```js
async function renderOverviewPage() {
  // 1. Render skeleton
  // 2. const data = await api.getPhaseProgress()
  // 3. selectedPhaseId = currentPhaseId (from data.currentPhase.id)
  // 4. renderPhase(data, selectedPhaseId)
  // 5. Load own activities for Section E (my activities table)
  //    const mine = await api.getActivities(user.id)
  //    renderMyActivities(mine)
}

function renderPhase(data, phaseId) {
  renderSectionA(data, phaseId)
  renderSectionB(data, phaseId)
  renderSectionC(data, phaseId)
  renderSectionD(data, phaseId)
  renderSectionE(data, phaseId)
}
```

### 7. `public/scripts/pages/log-progress.js` Changes

Inside the form, after the existing three toggle buttons and conditional on `selectedType === 'walk'`:

```
Added toggles (walk-only section, id="lp-walk-tags", hidden when non-walk):
  <button type="button" class="lp-toggle" id="tog-hill">Hill / terrain walk</button>
  <button type="button" class="lp-toggle" id="tog-gear">Full-gear walk (Camino pack)</button>
```

The `handleLPSubmit` function adds to the activity payload (walk only):
```js
is_hill_walk:      document.getElementById('tog-hill').classList.contains('lp-toggle-on'),
is_full_gear_walk: document.getElementById('tog-gear').classList.contains('lp-toggle-on'),
```

Non-walk activities send `is_hill_walk: false, is_full_gear_walk: false` (or omit the fields; the DB defaults cover it).

### 8. `public/scripts/activity-modal.js` Changes

In `_render()`, after the existing three toggles, add inside the tags section:

```html
<div id="amod-walk-tags" style="display: ${a.activity_type === 'walk' ? '' : 'none'}">
  <button type="button" class="lp-toggle${a.is_hill_walk ? ' lp-toggle-on' : ''}" id="amod-hill">
    Hill / terrain walk
  </button>
  <button type="button" class="lp-toggle${a.is_full_gear_walk ? ' lp-toggle-on' : ''}" id="amod-gear">
    Full-gear walk (Camino pack)
  </button>
</div>
```

Both toggles are wired with the same `classList.toggle('lp-toggle-on')` pattern used for existing toggles.

The type-change handler additionally shows/hides `#amod-walk-tags` based on `selectedType === 'walk'`.

The save handler adds to `updates`:
```js
is_hill_walk:      selectedType === 'walk' && document.getElementById('amod-hill').classList.contains('lp-toggle-on'),
is_full_gear_walk: selectedType === 'walk' && document.getElementById('amod-gear').classList.contains('lp-toggle-on'),
```

---

## Data Models

### Extended `activities` table

| Column             | Type    | Nullable | Default | Notes                            |
|--------------------|---------|----------|---------|----------------------------------|
| `is_hill_walk`     | BOOLEAN | NO       | FALSE   | Added by migration 002           |
| `is_full_gear_walk`| BOOLEAN | NO       | FALSE   | Added by migration 002           |
| (all existing cols)| …       | …        | …       | Unchanged                        |

### PhaseResult (returned by Progress_Calculator)

```
{
  phaseId: "foundation" | "expansion" | "trek-readiness",
  achieved: 0–100,
  goals: [
    { goalId, label, completed, target, pct }
  ],
  kudosSummary: {
    pilates: N, cycle: N, swim: N, hike: N, dance: N, sauna: N
  }
}
```

### API response shape (`GET /api/phase-progress`)

```json
{
  "currentPhase": {
    "id": "expansion",
    "name": "Expansion",
    "start": "2027-01-01",
    "end": "2027-03-31",
    "description": "…"
  },
  "travellers": [
    {
      "id": "<uuid>",
      "name": "Reinier",
      "phaseProgress": { "phaseId": "expansion", "achieved": 55, "goals": […], "kudosSummary": {…} },
      "programmeProgress": { "achieved": 22, "phases": […] },
      "kudosSummary": { "pilates": 8, "cycle": 2, "swim": 0, … }
    }
  ]
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Achievement percentage is bounded

*For any* array of walk activities for a single traveller and any phase configuration, `calculatePhaseProgress` SHALL return an `achieved` value in the closed interval [0, 100].

**Validates: Requirements 3.2, 3.11**

### Property 2: Empty activities yields zero achievement

*For any* valid phase configuration, calling `calculatePhaseProgress` with an empty activities array SHALL return `achieved = 0` and `completed = 0` for every goal.

**Validates: Requirements 3.2, 14.2**

### Property 3: Traveller isolation — independent calculations are equal to partitioned joint calculation

*For any* two sets of activities belonging to two different travellers (disjoint `user_id`), calling `calculatePhaseProgress` on each set individually SHALL produce the same result as calling it on the merged set after partitioning by `user_id`.

**Validates: Requirements 3.1, 13.1**

### Property 4: Kudos activities never increase achievement

*For any* array of walk activities producing achievement A, adding any number of non-walk activity records SHALL not change the value of `achieved` returned by `calculatePhaseProgress`.

**Validates: Requirements 3.10, 9.3**

### Property 5: Cumulative progress — no week is permanently failed

*For any* set of activities and any phase, the achievement percentage returned SHALL equal `sum_of_completed_occurrences / sum_of_total_required_occurrences × 100`, not a week-by-week pass/fail reduction.

**Validates: Requirements 3.11**

### Property 6: No double-counting within a single goal

*For any* walk activity that qualifies for a given goal occurrence, the goal's `completed` count SHALL increase by at most 1 regardless of how many qualifying attributes the activity has.

**Validates: Requirements 3.7, 3.12**

### Property 7: Full-gear walk toggle round-trip

*For any* `is_full_gear_walk` boolean value submitted via the log form, the value stored in the DB and subsequently returned by `GET /api/activities` SHALL equal the submitted value.

**Validates: Requirements 11.3, 1.1, 1.2**

### Property 8: Hill-walk toggle round-trip

*For any* `is_hill_walk` boolean value submitted via the log form, the value stored in the DB and subsequently returned by `GET /api/activities` SHALL equal the submitted value.

**Validates: Requirements 11.3, 1.1, 1.2**

### Property 9: Programme achievement includes all phases

*For any* set of activities, `calculateProgrammeProgress` SHALL include the goal targets from all three phases in its denominator, so that `programmeAchieved ≤ calculatePhaseProgress(currentPhase).achieved`.

**Validates: Requirements 3.3**

---

## Error Handling

| Scenario | Behaviour |
|---|---|
| Supabase fetch fails in `/api/phase-progress` | Return HTTP 500 `{ "error": "<message>" }` |
| Traveller has no activities | Return 0% for all goals (not an error) |
| Activity has `distance_km = NULL` | Treat as 0 km for distance goals |
| Activity has `is_hill_walk = NULL` (pre-migration rows) | Treat as FALSE |
| Phase date configuration is missing | Log error server-side; return HTTP 500 |
| Client fetch fails in overview page | Show inline error message per section; do not crash other sections |
| Phase selector switched while loading | Cancel/ignore previous render; apply newly selected phase |

---

## Testing Strategy

### Unit / Property Tests (`src/progress.test.js`)

Property-based testing is applicable here because `src/progress.js` is a pure function module. Use [fast-check](https://github.com/dubzzz/fast-check) (Node-compatible, no build required for tests with a simple test runner).

Each property test runs minimum 100 iterations.

*Test for Property 1 — Achievement bounded [0, 100]*
- Generator: arbitrary arrays of walk activities with random dates within Phase 1 date range and random `distance_km` (0–30)
- Assert: `result.achieved >= 0 && result.achieved <= 100`
- Tag: *Feature: phase-dashboard, Property 1: achievement percentage is bounded*

*Test for Property 2 — Empty activities → zero*
- Generator: arbitrary phase config
- Input: empty activities array `[]`
- Assert: `result.achieved === 0` and all `goal.completed === 0`
- Tag: *Feature: phase-dashboard, Property 2: empty activities yields zero achievement*

*Test for Property 3 — Traveller isolation*
- Generator: two independent sets of walk activities for two distinct `user_id` values
- Merge both sets; partition by `user_id`; call calculator on each partition
- Assert: individual results match partitioned results
- Tag: *Feature: phase-dashboard, Property 3: traveller isolation*

*Test for Property 4 — Kudos do not affect achievement*
- Generator: array of walk activities (baseline), plus arbitrary non-walk activities
- Assert: `achieved` with kudos == `achieved` without kudos
- Tag: *Feature: phase-dashboard, Property 4: kudos activities never increase achievement*

*Test for Property 5 — Cumulative (no week permanently failed)*
- Generator: walk activities spread across multiple weeks of Phase 1; some weeks have no activities
- Assert: `result.achieved == Math.round(completed / total * 100)` where `completed` and `total` are summed across all goals
- Tag: *Feature: phase-dashboard, Property 5: cumulative progress*

*Test for Property 6 — No double-counting within goal*
- Generator: single walk activity that qualifies for multiple goals (e.g., long hill walk with full gear in Phase 2)
- Assert: each goal's `completed` increments by exactly 1 or 0, never more
- Tag: *Feature: phase-dashboard, Property 6: no double-counting*

*Test for Property 9 — Programme ≤ phase achievement*
- Generator: activities array for current phase only
- Assert: `programmeProgress.achieved <= phaseProgress.achieved`
- Tag: *Feature: phase-dashboard, Property 9: programme achievement includes all phases*

### Integration Tests

**Toggle round-trip (Properties 7 & 8)**
- POST an activity with `is_hill_walk: true, is_full_gear_walk: true`
- GET `/api/activities?user_id=<id>`
- Assert returned record has matching boolean values
- Run 2–3 representative examples (true/false combinations)

**Phase progress endpoint structure**
- GET `/api/phase-progress`
- Assert response has `currentPhase` and `travellers` array with required fields

### Unit Tests (example-based)

- `findConsecutiveDaySessions`: test with 0 days, 1 day, 2 adjacent days, 3 adjacent days, gap of 1 day, gap of 2 days
- `getBiweeklyPeriods`: test with 4-week phase, 5-week phase (odd trailing), 2-week phase
- `getTaperStart`: test Phase 3 end date returns correct date
- Phase 1 Goal 1c: single 10 km walk in correct bi-weekly window → completed = 1
- Phase 2 Goal 2c: `is_hill_walk = FALSE` on all walks → completed = 0
- Phase 3 Goal 3c: 2 walks in session with pack → completed = 2, target = session_count × 3

### UI Smoke Tests (manual)

- Log a walk with both new toggles active → verify displayed in activity history
- Edit activity in modal → toggle hill-walk off, save → verify updated value
- Dashboard loads with all 4 traveller cards visible
- Phase selector switches between all three phases without errors
- Taper notice appears when `today` is set to 25 May 2027 (Phase 3 final 10 days)
