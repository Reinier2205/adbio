# Requirements Document

## Introduction

The DelNorte dashboard currently shows general team activity statistics. This feature replaces the overview page with a phase-based training achievement dashboard that makes the three structured training phases and their measurable walking goals the primary focus. Each of the four travellers (Reinier, Drikkie, Annatjie, Letitia) must be able to answer one question from the dashboard: **Am I on track to be physically ready for the Camino del Norte?**

The feature spans: a new DB migration adding hill-walk and full-gear-walk flags to the activities table; a centralised server-side progress calculation module; a new API endpoint; updated phase configuration descriptions; a redesigned overview page; new toggle controls in the activity log form; and updated activity-edit modal support for the new fields.

## Glossary

- **Traveller**: One of the four participants — Reinier, Drikkie, Annatjie, Letitia. The DB seed stores `Annelié` and `Lettie`; the application displays `Annatjie` and `Letitia`. The name mapping must be verified against actual DB values before go-live.
- **Phase**: One of three consecutive training periods defined in `config.js` as `TRAINING_PHASES`.
- **Walking Goal**: A measurable target for `walk`-type activities that counts towards phase achievement percentage.
- **Kudos Activity**: A non-walking activity (pilates, cycle, swim, hike, dance, sauna, strength, stretching) that provides encouragement but never contributes to achievement percentage.
- **Phase Achievement %**: Percentage of completed walking goal occurrences vs total required occurrences within the phase, calculated cumulatively.
- **Programme Achievement %**: Weighted percentage of completed walking goal occurrences across all three phases, including future phases in the denominator.
- **Consecutive Walking Days**: Two or more calendar days with at least one `walk` activity each, where the dates are adjacent with no gap.
- **Full-Gear Walk**: A `walk` activity with `is_full_gear_walk = TRUE`, indicating the traveller carried the Camino pack.
- **Hill Walk**: A `walk` activity with `is_hill_walk = TRUE`, indicating varied or hilly terrain.
- **Long Walk**: A `walk` activity with `distance_km >= 10`.
- **Progress_Calculator**: The server-side module `src/progress.js` that centralises all phase goal calculations.
- **Phase_Progress_API**: The new `GET /api/phase-progress` endpoint.
- **Dashboard_UI**: The redesigned `public/scripts/pages/overview.js` page.
- **Log_Form**: The activity entry form in `public/scripts/pages/log-progress.js`.
- **Activity_Modal**: The shared edit modal in `public/scripts/activity-modal.js`.

---

## Requirements

### Requirement 1: Database Schema Extension

**User Story:** As a developer, I want to record whether a walk was on hilly/varied terrain and whether the traveller carried the full Camino pack, so that Phase 2 and Phase 3 walking goals can be tracked.

#### Acceptance Criteria

1. THE Database SHALL add a boolean column `is_hill_walk` (default FALSE, NOT NULL) to the `activities` table via migration `002_activity_tags.sql`.
2. THE Database SHALL add a boolean column `is_full_gear_walk` (default FALSE, NOT NULL) to the `activities` table via migration `002_activity_tags.sql`.
3. WHEN the migration is applied, THE Database SHALL preserve all existing activity rows with both new columns set to FALSE.
4. THE migration SHALL be backward-compatible and SHALL NOT drop, rename, or alter any existing column.

---

### Requirement 2: Phase Configuration Update

**User Story:** As a traveller, I want the phase cards to show the measurable walking goals for each phase, so that I know exactly what I am training towards.

#### Acceptance Criteria

1. WHEN `config.js` is updated, THE TRAINING_PHASES array SHALL retain the existing phase `id`, `name`, `start`, and `end` values unchanged.
2. THE Foundation phase description SHALL state: "Establish consistent walking habit and build basic endurance. Minimum 10.5 km/week, at least 2 walks per week, complete a 10 km walk every second week."
3. THE Expansion phase description SHALL state: "Increase weekly distance and experience on varied terrain. Minimum 20 km/week, one 10 km+ walk per week, one hill/terrain walk per week, one full-gear walk per month."
4. THE Trek_Readiness phase description SHALL state: "Prepare for consecutive walking days with Camino equipment. Every second week: two consecutive walking days each exceeding 10 km; full pack on at least 3 days during consecutive sessions. Taper the final 10 days."
5. THE Foundation phase `weeklyStructure` SHALL list: "2+ walks/week · min 10.5 km/week · 10 km walk every 2nd week · Kudos: Pilates 2×/week, stretching."
6. THE Expansion phase `weeklyStructure` SHALL list: "2+ walks/week · min 20 km/week · 1×10 km+ walk/week · 1 hill walk/week · 1 full-gear walk/month · Kudos: Pilates, cycling, swimming."
7. THE Trek_Readiness phase `weeklyStructure` SHALL list: "Every 2nd week: 2 consecutive days 10 km+ each · 3 full-gear days per consecutive session · Taper final 10 days · Kudos: recovery."

---

### Requirement 3: Progress Calculation Module

**User Story:** As a developer, I want a single calculation module for all phase goals, so that progress figures are consistent across the API, dashboard, and any future views.

#### Acceptance Criteria

1. THE Progress_Calculator SHALL be implemented as `src/progress.js` and exported as a module.
2. THE Progress_Calculator SHALL export a function `calculatePhaseProgress(activities, phaseConfig, today)` that returns a structured result for one phase and one traveller.
3. THE Progress_Calculator SHALL export a function `calculateProgrammeProgress(activities, phases, today)` that aggregates results across all three phases and returns an overall programme achievement percentage.
4. WHEN calculating Phase 1 (Foundation) walking goals, THE Progress_Calculator SHALL evaluate:
   - **Goal 1a** – weekly distance: count of calendar weeks within the phase where cumulative walk km ≥ 10.5. Target = number of complete calendar weeks in the phase.
   - **Goal 1b** – individual walk distance: count of walk activities with `distance_km > 5`. Target = all walks during the phase (informational; not a fixed quota target — see notes below).
   - **Goal 1c** – long walk frequency: count of bi-weekly periods (every two calendar weeks) within the phase that contain at least one walk with `distance_km >= 10`. Target = number of bi-weekly periods.
   - **Goal 1d** – walks per week: count of calendar weeks within the phase where the traveller logged at least 2 `walk` activities. Target = number of complete calendar weeks in the phase.
5. WHEN calculating Phase 2 (Expansion) walking goals, THE Progress_Calculator SHALL evaluate:
   - **Goal 2a** – weekly distance: count of calendar weeks where cumulative walk km ≥ 20. Target = number of complete calendar weeks in the phase.
   - **Goal 2b** – weekly long walk: count of calendar weeks containing at least one walk with `distance_km >= 10`. Target = number of complete calendar weeks.
   - **Goal 2c** – weekly hill walk: count of calendar weeks containing at least one walk with `is_hill_walk = TRUE`. Target = number of complete calendar weeks.
   - **Goal 2d** – monthly full-gear walk: count of calendar months within the phase that contain at least one walk with `is_full_gear_walk = TRUE`. Target = number of calendar months.
6. WHEN calculating Phase 3 (Trek Readiness) walking goals, THE Progress_Calculator SHALL evaluate:
   - **Goal 3a** – bi-weekly consecutive days: count of bi-weekly periods containing at least two adjacent calendar days each with a walk activity. Target = number of bi-weekly periods.
   - **Goal 3b** – consecutive-day distance: within identified consecutive-day sessions, count of individual walking days where `distance_km > 10`. Target = total walking days across all consecutive sessions in the phase.
   - **Goal 3c** – pack days in consecutive sessions: count of walk activities within consecutive-day sessions that have `is_full_gear_walk = TRUE`. Target = (number of consecutive sessions × 3).
7. WHEN a walk activity satisfies multiple goal criteria simultaneously (e.g., a 12 km hill walk counts for both Goal 2b and Goal 2c), THE Progress_Calculator SHALL count it towards each applicable goal without double-counting within a single goal.
8. WHEN the current date falls within the phase taper period (final 10 calendar days of Phase 3: 22 May – 31 May 2027), THE Progress_Calculator SHALL NOT penalise the traveller for missed goals during those days; the target denominators for that period SHALL be excluded.
9. WHEN the current date is before a phase's start date, THE Progress_Calculator SHALL return 0 completed and the full planned target for that phase.
10. THE Progress_Calculator SHALL accept only `walk`-type activities as contributions to walking goal scores; all other activity types SHALL be classified as kudos.
11. WHEN calculating phase achievement %, THE Progress_Calculator SHALL use cumulative progress (sum of completed occurrences ÷ sum of required occurrences) and SHALL NOT use week-by-week pass/fail.
12. WHEN an activity has already been counted for one occurrence of a goal, THE Progress_Calculator SHALL NOT count it again for the same goal occurrence.

---

### Requirement 4: Phase Progress API Endpoint

**User Story:** As the Dashboard_UI, I want a single API call that returns phase and programme progress for all travellers, so that I can render the dashboard without multiple round trips.

#### Acceptance Criteria

1. THE Phase_Progress_API SHALL accept `GET /api/phase-progress` requests.
2. WHEN the request includes a valid Bearer token, THE Phase_Progress_API SHALL return progress data for all four travellers.
3. WHEN the request does not include a valid Bearer token, THE Phase_Progress_API SHALL still return progress data (read-only, unauthenticated access permitted, consistent with existing `/api/activities` policy).
4. THE Phase_Progress_API SHALL return a JSON object with the following top-level structure:
   ```
   {
     "currentPhase": { id, name, start, end, description },
     "travellers": [ { id, name, phaseProgress, programmeProgress, goalBreakdown, kudosSummary }, … ]
   }
   ```
5. WHEN building `goalBreakdown`, THE Phase_Progress_API SHALL include one entry per walking goal with fields: `goalId`, `label`, `completed`, `target`, `pct`.
6. THE Phase_Progress_API SHALL use `Progress_Calculator` for all calculations and SHALL NOT contain inline progress logic.
7. THE Phase_Progress_API SHALL fetch all activities for all travellers in a single Supabase query and pass them, partitioned by user, to `Progress_Calculator`.
8. IF a Supabase query fails, THE Phase_Progress_API SHALL return HTTP 500 with an `{ "error": "…" }` body.

---

### Requirement 5: Dashboard Redesign – Current Phase Section (Section A)

**User Story:** As a traveller, I want to immediately see which training phase I am in and how close I am to completing it, so that I stay motivated and focused.

#### Acceptance Criteria

1. WHEN the overview page loads, THE Dashboard_UI SHALL display a "Current phase" section as the most prominent element on the page.
2. THE Dashboard_UI SHALL show the current phase number (e.g., "Phase 1"), name, date range, and objective text.
3. THE Dashboard_UI SHALL display the authenticated traveller's phase achievement percentage as a large progress bar with a numeric label (e.g., "47%").
4. THE Dashboard_UI SHALL list each walking goal with its status: completed count, target count, and a per-goal progress indicator.
5. WHEN all walking goals for the current phase are met (phase achievement = 100%), THE Dashboard_UI SHALL display a completion indicator distinct from an in-progress state.
6. WHEN the current date is in the Phase 3 taper period, THE Dashboard_UI SHALL display a "Taper period – rest and recover" notice instead of outstanding goal warnings.

---

### Requirement 6: Dashboard Redesign – Phase Goals Table (Section B)

**User Story:** As a traveller, I want to see each measurable goal as an individual progress indicator, so that I know exactly which targets I have met and which I still need to work on.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL render a phase goals table with one row per walking goal for the current phase.
2. EACH row SHALL display: goal label, target quantity, actual achieved quantity, and progress percentage.
3. THE Dashboard_UI SHALL visually distinguish goals that are on-track (actual ≥ target pro-rated to current date) from goals that are behind.
4. THE Dashboard_UI SHALL show kudos activities in a separate labelled section and SHALL NOT include kudos counts in the goals table.

---

### Requirement 7: Dashboard Redesign – Individual Traveller Cards (Section C)

**User Story:** As a traveller, I want to see a card for each person showing their individual phase progress and overall programme progress, so that the group can encourage each other.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL render one card per traveller for all four travellers: Reinier, Drikkie, Annatjie, Letitia.
2. EACH card SHALL display: traveller name, phase achievement %, a phase progress bar, and overall programme achievement %.
3. EACH card SHALL list each walking goal for the current phase with individual achieved vs target counts.
4. EACH card SHALL display a kudos summary (count per kudos activity type) in a visually separate area labelled "Supporting activities".
5. THE Dashboard_UI SHALL apply consistent card layout and SHALL NOT show any one traveller's card larger than another's.

---

### Requirement 8: Dashboard Redesign – Group Comparison (Section D)

**User Story:** As a traveller, I want a compact group view showing everyone's key numbers side by side, so that we can encourage each other without it becoming a leaderboard.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL render a compact group comparison section showing all four travellers in a single view.
2. EACH entry SHALL display: traveller name, phase achievement %, overall programme %, and count of outstanding walking goals.
3. THE Dashboard_UI SHALL frame the section as group encouragement and SHALL NOT use ranking language (no "leader", "first place", etc.).
4. THE Dashboard_UI SHALL label outstanding goals with neutral language such as "goals remaining".

---

### Requirement 9: Dashboard Redesign – Kudos Section (Section E)

**User Story:** As a traveller, I want my supporting activities recognised separately, so that I feel encouraged without those activities inflating my walking achievement scores.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL render a "Supporting activities" section below the main phase sections.
2. THE section SHALL list counts per kudos activity type (pilates, cycle, swim, hike, dance, sauna) for the authenticated traveller.
3. THE Dashboard_UI SHALL label this section clearly as separate from walking achievement.
4. THE kudos counts SHALL reflect the current phase period only, not all-time totals.

---

### Requirement 10: Historical and Future Phase Navigation

**User Story:** As a traveller, I want to browse all three phases — past, present, and future — to review my history and see what is coming.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL provide a phase selector allowing the user to view any of the three phases.
2. WHEN viewing a completed phase, THE Dashboard_UI SHALL show actual achieved totals and final achievement %.
3. WHEN viewing a future phase, THE Dashboard_UI SHALL show planned targets with zero actual values and SHALL NOT display any achieved percentage.
4. WHEN viewing a future phase, THE Dashboard_UI SHALL label it clearly as "Upcoming" and SHALL NOT show it as in-progress or completed.

---

### Requirement 11: Activity Log – New Walking Tags

**User Story:** As a traveller, I want to tag a walk as a hill/terrain walk or a full-gear walk when logging it, so that my Phase 2 and Phase 3 goals are tracked correctly.

#### Acceptance Criteria

1. WHEN the activity type is `walk`, THE Log_Form SHALL display two additional toggle buttons: "Hill / terrain walk" and "Full-gear walk (Camino pack)".
2. WHEN the activity type is NOT `walk`, THE Log_Form SHALL hide both new toggle buttons.
3. WHEN the user submits a walk activity, THE Log_Form SHALL include `is_hill_walk` and `is_full_gear_walk` boolean values in the POST body.
4. THE Log_Form SHALL default both new toggles to OFF (false) for every new entry.

---

### Requirement 12: Activity Modal – New Walking Tags

**User Story:** As a traveller, I want to edit the hill/terrain and full-gear flags on an existing walk, so that I can correct mislabelled activities.

#### Acceptance Criteria

1. WHEN the Activity_Modal opens for a `walk` activity, THE Activity_Modal SHALL display the "Hill / terrain walk" and "Full-gear walk (Camino pack)" toggles with their current saved values.
2. WHEN the Activity_Modal opens for a non-walk activity, THE Activity_Modal SHALL hide both new toggles.
3. WHEN the user saves changes in the Activity_Modal, THE Activity_Modal SHALL include the current state of both toggles in the PATCH request body.

---

### Requirement 13: Data Integrity and Traveller Isolation

**User Story:** As a traveller, I want my activity data to affect only my own progress statistics, so that my scores are accurate and independent.

#### Acceptance Criteria

1. THE Progress_Calculator SHALL accept a filtered activity array for a single traveller and SHALL NOT mix activities from different travellers in a single calculation call.
2. THE Phase_Progress_API SHALL partition activities by `user_id` before passing them to `Progress_Calculator`.
3. WHEN a traveller has no activities in a phase, THE Progress_Calculator SHALL return 0% achievement and all goal counts at 0 completed.
4. THE Dashboard_UI SHALL load phase progress data for all travellers in a single API call and SHALL NOT make separate per-traveller requests.

---

### Requirement 14: No Artificial or Default Data

**User Story:** As a traveller, I want all displayed numbers to reflect only real logged activities, so that I can trust the dashboard figures.

#### Acceptance Criteria

1. THE Dashboard_UI SHALL NOT display placeholder percentages, mock activity counts, or default achievement values.
2. WHEN a traveller has logged no activities, THE Dashboard_UI SHALL display 0% and 0/N goal counts.
3. THE Phase_Progress_API SHALL NOT inject, infer, or fabricate activity records.

---

### Requirement 15: Preservation of Existing Features

**User Story:** As a traveller, I want all existing features (activity logging, gear audit, weight tracking, Pilates videos, trail fuel) to continue working after the redesign, so that nothing is broken.

#### Acceptance Criteria

1. WHEN the overview page is redesigned, THE Dashboard_UI SHALL retain the "My activities" table with edit and delete functionality.
2. THE existing `/api/activities`, `/api/dashboard`, `/api/weight`, `/api/gear`, and `/api/videos` endpoints SHALL continue to function without modification.
3. THE existing DB tables (`travelers`, `activities`, `weight_entries`, `gear_items`, `pilates_videos`) SHALL retain all existing columns and data.
4. THE existing auth flow (name-based Bearer token) SHALL be used without modification for the new endpoint.
