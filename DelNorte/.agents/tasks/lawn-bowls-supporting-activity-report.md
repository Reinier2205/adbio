# Investigation Report: Lawn Bowls does not appear as a Supporting Activity

## Summary answer

Lawn Bowls is not a first-class activity type in the database. The UI saves a Lawn Bowls session as `activity_type = 'hike'` with `notes = 'Lawn Bowls'` (public/scripts/app.js:343-353). The Worker's classification in `src/progress.js` puts every `'hike'` into the **walking** bucket (`WALK_TYPES = new Set(['walk', 'hike'])`, line 22), so a Lawn Bowls session is classified as a walk, never as a kudos/supporting activity. The "Supporting activities" strip on the Overview page is built from `kudosSummary`, which has keys only for `pilates, cycle, swim, dance, sauna, other` (progress.js:231), and the front-end `KUDOS` badge list in overview.js:265-271 likewise has no bowling entry. Result: the saved Lawn Bowls activity counts as a *walk* (potentially inflating walking-km goals) and appears nowhere in the supporting-activities strip.

The exact term in the UI is **"Supporting activities"** — the `cross-training-card` label rendered in `public/scripts/pages/overview.js:282`.

## Evidence

### 1. Where the "Supporting activities" list is defined

- `public/scripts/pages/overview.js:256-288` — `_buildCrossTraining(phaseResult, traveller)`:
  ```js
  const KUDOS = [
      { key: 'pilates', emoji: '🧘', label: 'Pilates' },
      { key: 'cycle',   emoji: '🚴', label: 'Cycle'   },
      { key: 'sauna',   emoji: '🧖', label: 'Sauna'   },
      { key: 'swim',    emoji: '🏊', label: 'Swim'    },
      { key: 'dance',   emoji: '💃', label: 'Dance'   },
  ];
  const kudoBadges = KUDOS.filter(k => (summary[k.key] || 0) > 0).map(...)
  ```
  and the card:
  ```html
  <div class="cross-training-card">
      <span class="cross-training-label">Supporting activities</span>
  ```
  `summary` comes from `(phaseResult && phaseResult.kudosSummary) || traveller.kudosSummary` (line 258), i.e. from the Worker's `/api/phase-progress` response.

- `src/progress.js:22-23`:
  ```js
  const WALK_TYPES = new Set(['walk', 'hike']);
  const KNOWN_KUDOS_TYPES = new Set(['pilates', 'cycle', 'swim', 'dance', 'sauna']);
  ```

- `src/progress.js:210-220` — `classifyActivities()`:
  ```js
  if (WALK_TYPES.has(a.activity_type)) {
      walkingActivities.push(a);
  } else {
      kudosActivities.push(a);
  }
  ```

- `src/progress.js:230-243` — `computeKudosSummary(activities)`:
  ```js
  const summary = { pilates: 0, cycle: 0, swim: 0, dance: 0, sauna: 0, other: 0 };
  for (const a of activities) {
      if (WALK_TYPES.has(a.activity_type)) continue; // skip walking activities
  ```

- `src/progress.js:516-545` — `calculatePhaseProgress()` calls `classifyActivities(activities)`, feeds `walkingActivities` into the phase goal calculators, and computes `kudosSummary = computeKudosSummary(phaseKudos)`. Since a bowls activity is `activity_type='hike'`, it lands in `walkingActivities` and is skipped by `computeKudosSummary` even if it somehow reached it.

So the exclude rule is: anything typed `walk` or `hike` is a walk; only `pilates, cycle, swim, dance, sauna` (and anything else, bucketed as `other`) are supporting activities. Note also that `other` is never rendered in the overview strip (no KUDOS entry with `key: 'other'`).

### 2. How Lawn Bowls is registered today (checklist)

- **Log sheet tile** — `public/index.html:127`:
  ```html
  <button class="sheet-chip" data-type="bowling">...Lawn Bowls</button>
  ```
  `public/scripts/app.js:284` — `const isBowling = selectedType === 'bowling';`
- **Save mapping** — `public/scripts/app.js:343-353`:
  ```js
  // Lawn Bowls maps to activity_type 'hike' with a 'Lawn Bowls' note tag
  const dbType = isBowling ? 'hike' : selectedType;
  const activity = {
      activity_type: dbType,
      ...
      notes: isBowling ? 'Lawn Bowls' : null,
  };
  ```
- **Activity list display (view)** — `public/scripts/pages/log-progress.js:63-69` reconstructs bowls from the note:
  ```js
  const isBowling = a.activity_type === 'hike' && a.notes && a.notes.includes('Lawn Bowls');
  const displayType = isBowling ? 'Lawn Bowls' : capitalize(a.activity_type);
  ```
  (This is why the Log Progress page shows it correctly while Overview does not.)
- **Edit modal** — `public/scripts/activity-modal.js:34`: `const types = ['walk','hike','pilates','cycle','dance','sauna'];` — **no 'bowling'**, so editing a bowls activity offers no Lawn Bowls tile; the note-based type survives only because it isn't cleared on edit (notes field not edited in the modal).
- **CSS** — `public/styles/main.css:1214`: `.activity-icon.bowling { background: #6B46C1; }` exists; `.lp-dot-*` classes (lines 1529-1535) cover walk/hike/pilates/cycle/dance/sauna/swim — **no `.lp-dot-bowling`**; no `.ov-dot-*` classes exist in the stylesheet at all.
- **DB** — `migrations/001_initial_schema.sql:19`:
  ```sql
  activity_type TEXT NOT NULL CHECK (activity_type IN ('walk', 'pilates', 'cycle', 'swim', 'hike', 'dance', 'sauna')),
  ```
  No 'bowling' allowed, which is why the front-end uses the `'hike' + notes` hack. Migration `002_activity_tag...` (tag columns) does not change this.

### 3. Answer to question 4 — type string saved

The activity is saved with `activity_type = 'hike'` and `notes = 'Lawn Bowls'`. There is no `lawn bowls`/`bowling` type string in the database; 'bowling' exists only as the sheet chip's `data-type` client-side.

### 4. Secondary effects

- **Walking goals inflated**: because bowls is stored as `'hike'` and the log sheet allows distance entry for bowling (`app.js:285` — `hasDistance = isWalk || ... || isBowling`), any bowls session with a distance value is fed into `walkingActivities` and counted toward Goal 1a (weekly ≥12 km) and Goal 1b (walks >5 km) in `src/progress.js:286-299`. It can also count toward Goal 1c (long ≥10 km) if distance ≥10.
- **Dashboard weekly stats** (`src/index.js:188-220`, `handleDashboard`): a `'hike'`-typed bowls activity falls into the `else` branch and is counted as `other_activities`, not walking — again invisible as lawn bowls.

## Conclusions

The bug is in classification, not in saving. The activity exists in the DB but is classified as a walk by `classifyActivities`, so it never reaches `kudosSummary`, and even if it did, neither `computeKudosSummary` nor the overview `KUDOS` list has a bowling key.

## Recommended fixes (two options; Option A is the complete fix)

### Option A — make `bowling` a real activity type (recommended)

1. **DB**: add `'bowling'` to the CHECK constraint in the live Supabase `activities` table and in `migrations/001_initial_schema.sql:19` (or a new migration `003_add_bowling_type.sql` using `ALTER TABLE ... DROP CONSTRAINT ... ADD CONSTRAINT ...` — the constraint name is auto-generated, check with `\d activities`). Also add `migrations/003_...` backfill: `UPDATE activities SET activity_type='bowling', notes=NULL WHERE activity_type='hike' AND notes LIKE '%Lawn Bowls%';` (keep a marker if notes should be preserved).
2. **app.js:344**: drop the mapping — `const dbType = selectedType;` (the chip already uses `data-type="bowling"`). Keep `notes: null` for bowls, or preserve a 'Lawn Bowls' note for display.
3. **src/progress.js**: add `'bowling'` to `KNOWN_KUDOS_TYPES` (line 23) — it is then automatically excluded from `WALK_TYPES` and counted in `computeKudosSummary`; add `bowling: 0` to the `summary` initializer (line 231) and to the JSDoc shape.
4. **overview.js:265-271**: add `{ key: 'bowling', emoji: <bowls SVG or 🎳>, label: 'Lawn Bowls' }` to `KUDOS` (the lawn-bowls SVG is already defined in `log-progress.js:66` and `index.html:127`; extract/reuse).
5. **activity-modal.js:34**: add `'bowling'` to the `types` array; treat it like cycle/swim for distance fields (distance shown), and ensure `amod-walk-tags` stays hidden for it (add to the `walk`/`hike` check exclusions — it already is, since it only shows for walk/hike).
6. **log-progress.js:63**: change detection to `a.activity_type === 'bowling' || (a.activity_type === 'hike' && a.notes && a.notes.includes('Lawn Bowls'))` so legacy entries still display as Lawn Bowls.
7. **main.css**: add `.lp-dot-bowling` (e.g. `background: #6B46C1;` matching `.activity-icon.bowling` at line 1214) and any `.ov-dot-*`/kudo-badge styling if the dot legend is extended.
8. Optionally: `src/index.js` `handleDashboard` (~line 211-220) — leave bowls in `other_activities` or add a `bowls_count`.
9. **Worker classification of legacy data**: `src/progress.js` `classifyActivities` should also route `activity_type === 'hike' && notes includes 'Lawn Bowls'` to kudos (as `bowling`) until backfill runs, so existing bowls sessions appear without DB migration timing risk.

### Option B — minimal fix (no DB change)

Keep the `'hike' + notes 'Lawn Bowls'` encoding, but teach the classifier about it: in `src/progress.js`, add a helper `isBowling(a)` (type `'hike'` and notes containing 'Lawn Bowls'), use it in `classifyActivities` (line 215: `if (WALK_TYPES.has(a.activity_type) && !isBowling(a))`) and in `computeKudosSummary` (count such activities as `bowling`), add `bowling: 0` to the summary, and add the `bowling` KUDOS entry in `overview.js`. Caveat: bowls sessions keep polluting walking goals unless `walkingActivities` filtering also excludes them (it would, via classifyActivities), and the hack stays fragile (notes are user-editable in principle, and the edit modal doesn't expose notes).

Either way, the user-visible outcome: a Lawn Bowls session shows a badge like "🎳 1 Lawn Bowls" in the Overview "Supporting activities" card and stops counting as a walk.
