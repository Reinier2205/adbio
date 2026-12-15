# Implementation Plan: Phase-Based Training Dashboard

## Overview

Implement the phase-based training achievement dashboard in dependency order: DB migration first, then the pure progress module, then the new API endpoint, then the frontend changes (config, log form, modal, overview page). Each task is self-contained and can be executed by a code-generation agent with access to the requirements and design documents.

The implementation language is **JavaScript** (vanilla JS SPA + Cloudflare Worker, no build step).

---

## Tasks

- [x] 1. Create DB migration for new activity tag columns
  - Create `migrations/002_activity_tags.sql` with two `ALTER TABLE` statements that add `is_hill_walk BOOLEAN NOT NULL DEFAULT FALSE` and `is_full_gear_walk BOOLEAN NOT NULL DEFAULT FALSE` to the `activities` table.
  - The migration must not modify any existing column.
  - Add a SQL comment at the top: `-- Migration 002: add hill-walk and full-gear-walk flags to activities`
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Create the centralised progress calculation module
  - Create `src/progress.js` as an ES module (use `export` syntax consistent with the Worker's existing `export default`).

  - [x] 2.0 Implement helper functions and exports
    - Implement helper functions: `getWeeksInPhase`, `getBiweeklyPeriods`, `getMonthsInPhase`, `getTaperStart`, `findConsecutiveDaySessions` as described in the design.
    - Implement `calculatePhaseProgress(activities, phaseConfig, today)` covering Phase 1 goals (1a, 1c, 1d — Goal 1b informational only), Phase 2 goals (2a–2d), Phase 3 goals (3a–3c) with taper exclusion.
    - Implement `calculateProgrammeProgress(activities, phases, today)` that calls `calculatePhaseProgress` for each phase and aggregates numerator/denominator.
    - Return types must match the `PhaseResult` and `ProgrammeResult` shapes in the design.
    - Non-walk activities must be excluded from walking goal counts; they may be collected into `kudosSummary` within `calculatePhaseProgress`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12_

  - [ ]* 2.1 Write property test: achievement percentage is bounded
    - Use fast-check; generate random walk activity arrays within Phase 1 date range; assert `result.achieved` ∈ [0, 100].
    - **Property 1: achievement percentage is bounded**
    - **Validates: Requirements 3.2, 3.11**

  - [ ]* 2.2 Write property test: empty activities yields zero achievement
    - Generate arbitrary phase configs; pass empty array; assert `achieved === 0` and all `completed === 0`.
    - **Property 2: empty activities yields zero achievement**
    - **Validates: Requirements 3.2, 14.2**

  - [ ]* 2.3 Write property test: kudos activities never increase achievement
    - Generate a base set of walk activities; compute baseline `achieved`; add arbitrary non-walk activities; assert `achieved` is unchanged.
    - **Property 4: kudos activities never increase achievement**
    - **Validates: Requirements 3.10, 9.3**

  - [ ]* 2.4 Write property test: cumulative progress formula
    - Generate walk activities spread across multiple weeks with some empty weeks; assert `achieved == sum(completed) / sum(target) * 100`.
    - **Property 5: cumulative progress — no week is permanently failed**
    - **Validates: Requirements 3.11**

  - [ ]* 2.5 Write property test: no double-counting within a goal
    - Generate a single walk activity qualifying for multiple goals (Phase 2 — long, hill, full-gear); assert each goal's `completed` increments by exactly 0 or 1.
    - **Property 6: no double-counting within a single goal**
    - **Validates: Requirements 3.7, 3.12**

  - [ ]* 2.6 Write unit tests for helper functions
    - `findConsecutiveDaySessions`: 0 days, 1 day, 2 adjacent, 3 adjacent, gap-of-1, gap-of-2.
    - `getBiweeklyPeriods`: 4-week phase, 5-week phase (odd trailing), 2-week phase.
    - `getTaperStart`: Phase 3 end date returns date 9 days earlier.
    - _Requirements: 3.6, 3.8_

- [x] 3. Checkpoint — progress module complete
  - Run all tests in `src/progress.test.js`. Ensure all property tests pass. Ask the user if any test is failing or the design needs clarification.

- [x] 4. Add `GET /api/phase-progress` endpoint to the Worker

  - [x] 4.0 Implement the endpoint handler and wire it
    - In `src/index.js`, add `handlePhaseProgress(env, corsHeaders)` function:
      - Fetch all activities (all columns including new ones) via Supabase: `activities?select=*,travelers(name,id)&order=activity_date.asc`.
      - Fetch all travelers to build id→name map.
      - Import `calculatePhaseProgress` and `calculateProgrammeProgress` from `./progress.js`.
      - Determine `currentPhase` using the same date-range logic as the existing `getCurrentPhase` utility (replicate inline or extract to a shared helper in `src/progress.js`).
      - For each traveller, partition activities by `user_id` and call both exported functions; build the response shape from the design.
      - Build `kudosSummary` for each traveller for the current phase period.
      - Return the full JSON object as defined in the design.
      - Return HTTP 500 `{ "error": message }` on any Supabase failure.
    - Add `case '/phase-progress':` to the route switch in `handleAPI`, before the existing `default` case.
    - Add `async getPhaseProgress()` method to `api.js` that calls `GET /api/phase-progress`.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 13.2_

  - [ ]* 4.1 Write integration test: endpoint response structure
    - GET `/api/phase-progress`; assert `currentPhase` and `travellers` are present and each traveller object has `phaseProgress`, `programmeProgress`, `kudosSummary`.
    - _Requirements: 4.4, 4.5_

- [x] 5. Update phase descriptions in `public/scripts/config.js`
  - Replace only the `description` and `weeklyStructure` fields for all three phases.
  - Do not change `id`, `name`, `start`, or `end` values.
  - Use the exact text from Requirements 2.2–2.7.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 6. Add hill-walk and full-gear toggles to the log-progress form
  - In `public/scripts/pages/log-progress.js`, add a `<div id="lp-walk-tags">` container immediately after the existing three toggle buttons, containing "Hill / terrain walk" (`id="tog-hill"`) and "Full-gear walk (Camino pack)" (`id="tog-gear"`) toggle buttons with class `lp-toggle`.
  - Show/hide `#lp-walk-tags` based on `selectedType === 'walk'` in the type-tile click handler (default: shown because initial type is `walk`).
  - In `handleLPSubmit`, when `activityType === 'walk'`, add `is_hill_walk` and `is_full_gear_walk` boolean fields to the activity payload from the toggle states.
  - For non-walk types, omit both fields (the DB default FALSE applies).
  - Reset both toggles to OFF in the post-submit form reset.
  - _Requirements: 11.1, 11.2, 11.3, 11.4_

- [x] 7. Add hill-walk and full-gear toggles to the activity edit modal
  - In `public/scripts/activity-modal.js`, inside `_render()`, add a `<div id="amod-walk-tags">` section after the existing three toggle buttons with the same two new toggles, initialised from `a.is_hill_walk` and `a.is_full_gear_walk`.
  - Display the section only when the initial `activity_type` is `walk`; hide otherwise.
  - In the type-change handler, show/hide `#amod-walk-tags` when `selectedType === 'walk'`.
  - In the save handler, include `is_hill_walk` and `is_full_gear_walk` in the `updates` object (force FALSE for non-walk types).
  - _Requirements: 12.1, 12.2, 12.3_

- [x] 8. Checkpoint — backend and form changes complete
  - Confirm the Worker deploys without errors. Log a test walk with both new toggles active and verify the activity is saved and returned with correct boolean values. Ask the user before continuing.

- [x] 9. Redesign `overview.js` — phase selector and Section A (Current Phase Hero)
  - In `public/scripts/pages/overview.js`, replace `renderOverviewPage` with the new implementation:
    - Render a `.ov-phase-tabs` bar with three buttons, one per phase, labelled "Phase 1 · Foundation", "Phase 2 · Expansion", "Phase 3 · Trek Readiness".
    - Set the active tab to the current phase on load.
    - Call `api.getPhaseProgress()` to fetch data for all travellers.
    - Render Section A (`.ov-phase-hero`) for the authenticated user: phase number badge, name, date range, objective text, large achievement %, full-width progress bar, and taper notice when applicable.
    - Wire phase-tab clicks to re-render all sections for the selected phase without a new network request (use cached `data`).
    - Display "Upcoming" label and 0% / planned targets when a future phase tab is selected.
    - _Requirements: 5.1, 5.2, 5.3, 5.5, 5.6, 10.1, 10.3, 10.4_

- [x] 10. Render Section B (Phase Goals Table)
  - Add `renderSectionB(data, phaseId, container)` to `overview.js`.
  - Render one row per walking goal with: label, actual/target count (`X / Y`), narrow progress bar, and percentage.
  - Colour-code rows: on-track if `completed >= target × (elapsedDays / phaseDays)`, otherwise behind.
  - Goal 1b (individual walk quality) is displayed as informational with label "Informational" and no behind/on-track indicator.
  - Kudos activities are listed in a separate sub-section labelled "Supporting activities" below the goals, not mixed into the table.
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 11. Render Section C (Traveller Cards)
  - Add `renderSectionC(data, phaseId, container, currentUserId)` to `overview.js`.
  - Render one `.ov-trav-card` per traveller in a responsive two-column grid.
  - Each card: name, phase achievement % + bar, programme %, per-goal X/Y list, kudos summary (labelled "Supporting activities") with badge-per-type counts for the current phase.
  - Apply a visual accent (e.g., `ov-trav-card--me` class) to the authenticated user's card.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 12. Render Section D (Group Comparison)
  - Add `renderSectionD(data, phaseId, container)` to `overview.js`.
  - Render a compact table/flex-row for all four travellers, sorted alphabetically by name.
  - Columns: name, phase % (with mini bar), programme %, "N goals remaining".
  - Use the heading "The team" and avoid any ranking language.
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 13. Render Section E (Kudos Section for authenticated traveller)
  - Add `renderSectionE(data, phaseId, container, currentUserId)` to `overview.js`.
  - Render a "Supporting activities — this phase" section showing count-per-kudos-type for the authenticated traveller for the selected phase period.
  - Only show types with count > 0.
  - Use `.ov-kudos-chip` elements with text like "Pilates ×12".
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [x] 14. Retain "My activities" table on overview page
  - After Sections A–E, preserve the existing `renderMyActivities` call that loads and renders the authenticated traveller's activity history with edit/delete via `activityModal`.
  - Keep the "+ Log activity" button that navigates to `log-progress`.
  - _Requirements: 15.1_

- [x] 15. Add CSS for new dashboard components
  - In `public/styles/main.css`, add styles for all new class names introduced in tasks 9–14:
    - `.ov-phase-tabs`, `.ov-phase-tab`, `.ov-phase-tab--active`
    - `.ov-phase-hero`, `.ov-phase-hero-header`, `.ov-phase-objective`, `.ov-phase-pct`, `.ov-phase-bar`, `.ov-phase-status`
    - `.ov-goals-table`, `.ov-goal-row`, `.ov-goal-label`, `.ov-goal-numbers`, `.ov-goal-mini-bar`, `.ov-goal-pct`, `.ov-goal-status`, `.ov-goal-status--on-track`, `.ov-goal-status--behind`
    - `.ov-traveller-cards`, `.ov-trav-card`, `.ov-trav-card--me`, `.ov-trav-name`, `.ov-trav-bar`, `.ov-trav-kudos`
    - `.ov-group-comparison`, `.ov-group-table`
    - `.ov-kudos-section`, `.ov-kudos-grid`, `.ov-kudos-chip`
  - Use existing CSS variables (`--color-forest-green`, `--color-camino-yellow`, etc.) for all colours.
  - Ensure mobile-first responsive layout for traveller cards (1-col on mobile, 2-col on tablet+).
  - _Requirements: 5.1–5.6, 7.5, 8.3_

- [x] 16. Final Checkpoint — Ensure all tests pass
  - Run all tests in `src/progress.test.js`. Verify the overview page loads correctly, all four traveller cards display, phase selector works for all three phases, and the taper notice condition can be tested by temporarily setting `today` to 25 May 2027. Ask the user if any issues arise.

---

## Notes

- Tasks marked with `*` are optional property/unit tests — they should be implemented for correctness but can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Checkpoints (tasks 3, 8, 16) require human confirmation before proceeding.
- DB migration (task 1) must be applied to Supabase before task 4 (the endpoint) is functional.
- The progress module (task 2) has no browser or Worker dependencies — it can be tested in Node with fast-check.
- The name mapping (`Annelié` → `Annatjie`, `Lettie` → `Letitia`) must be verified against actual DB values; if DB names differ from display names, add a name normalisation map in `src/progress.js` or `src/index.js`.

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.0"] },
    { "id": 2, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 3, "tasks": ["3"] },
    { "id": 4, "tasks": ["4.0", "5", "6", "7"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["9"] },
    { "id": 8, "tasks": ["10", "11", "12", "13", "14", "15"] },
    { "id": 9, "tasks": ["16"] }
  ]
}
```
