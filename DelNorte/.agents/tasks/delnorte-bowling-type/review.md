# Bowling as a first-class activity type (Lawn Bowls supporting activity)

This change makes `bowling` a real `activity_type` in the DelNorte tracker, replacing the front-end hack that stored a Lawn Bowls session as `hike` plus a `'Lawn Bowls'` note marker. It adds migration 003 (CHECK-constraint replacement, legacy backfill, manual Supabase execution documented in the file) and the matching 001 schema, drops the save hack in app.js, and threads a shared `isBowlingActivity` helper through the Worker's classification so that both direct `bowling` rows and legacy encoded rows count as kudos/supporting activities and are excluded from walking goals. The overview strip, log sheet, edit modal, and log list all display Lawn Bowls with a shared SVG icon and a purple tile dot. The core classification fix is correct and consistent on both sides of the migration boundary, but the feature is dead-on-arrival until migration 003 is actually run in Supabase, because every bowling save or edit writes `activity_type: 'bowling'` against a CHECK constraint that still rejects it.

**Verdict**: APPROVED

Watch for: run migration 003 in Supabase **before** deploying, or every Lawn Bowls save (new log sheet entry and edit of an existing legacy row) will fail the CHECK constraint (confirmed, mitigated by ordering). The backfill's `notes LIKE '%Lawn Bowls%'` predicate can swallow a genuine hike whose note merely mentions Lawn Bowls (possible, low likelihood). Migration 002's schema drift relative to the DO block's constraint search is worth a glance before running it by hand.

## High-level view

The classification core lives in `isBowlingActivity` in src/progress.js: a row is bowling if typed `bowling` or if it is the legacy `hike` + `'Lawn Bowls'` note encoding. `classifyActivities` uses it to keep bowling out of the walking bucket, so legacy rows stop inflating weekly-km and long-walk goals immediately, before the DB backfill runs. `computeKudosSummary` counts both encodings under a new `bowling` key, which the overview strip's KUDOS list renders as a badge.

The data model change is a two-part migration: 001 now allows `'bowling'` in the CHECK, and 003 replaces the auto-named live constraint and backfills legacy rows, converting them to `bowling` and nulling the note when it is exactly the marker. Because deployment does not apply migrations, the operator must run 003 in the Supabase SQL editor first; the front-end already writes `bowling` directly, so saves fail until that happens.

The client surface is now symmetric: the log sheet saves the chip's `bowling` type with no note, the edit modal offers a Lawn Bowls tile and re-types legacy rows as bowling (clearing the marker note on save), and the log list detects either encoding for display. The sheet's distance field stays available for bowling, matching the modal. A new shared `icons.js` holds the lawn-bowls SVG so the overview badge and the log list use one icon instead of a duplicated inline string.

The Worker dashboard gained a `bowling_count` bucket (legacy rows included) that sits alongside `other_activities`, so weekly stats can distinguish lawn bowls without touching walking totals.

<details>
<summary>Issues (4)</summary>

1. **Deploy-before-migration failure window** — the front-end saves `activity_type: 'bowling'` and the edit modal re-types legacy rows to `bowling`, but the live CHECK constraint rejects it until 003 is run by hand. Run 003 in the Supabase SQL editor before deploying the Worker/static assets (confirmed).
2. **Backfill false positive on notes** — `WHERE activity_type='hike' AND notes LIKE '%Lawn Bowls%'` converts any hike whose note merely mentions Lawn Bowls into a bowling row. Check for such rows before running 003 (possible).
3. **Constraint-drop loop matches any activity_type check** — the DO block drops every CHECK whose definition mentions `activity_type`; verify 002 didn't add another such constraint on the live table before executing (possible).
4. **Distance optionalness for bowling** — bowling allows a distance entry in both sheet and modal; if bowls sessions never have meaningful km, consider hiding the field to avoid accidental goal-adjacent data (possible, cosmetic).

</details>

<details>
<summary>Details</summary>

### Classification core: isBowlingActivity and the walking/kudos split

The whole legacy-compatibility story hangs on one helper in src/progress.js: `isBowlingActivity` returns true for a directly typed `bowling` row or for the legacy `hike` row with `'Lawn Bowls'` in its notes. `classifyActivities` uses it to keep bowling out of the walking bucket, so legacy encoded rows leave the walking pool the moment this Worker deploys, before the DB backfill runs. `computeKudosSummary` checks it first and increments `summary.bowling`; the initializer and the `buildZeroResult` shape both gained the `bowling: 0` key, so the overview badge filter can rely on the key existing on empty phases too.

One asymmetry worth noting (likely, pre-existing shape but newly reachable): the legacy note marker is matched with `notes.includes('Lawn Bowls')` in every code path, including the migration's `LIKE '%Lawn Bowls%'`. A genuine hike whose note says "passed the Lawn Bowls club" will be classified as bowling in the app and converted to `bowling` by the backfill, with the note preserved (it only nulls when the note is exactly the marker). That row then permanently counts as a supporting activity and drops out of walking goals. There is no disambiguation possible after the fact; the only mitigation is eyeballing the affected rows before running 003. Confidence: possible, since it depends on user-authored notes.

### Migration 003 and schema parity

The migration replaces the live CHECK constraint by discovering its auto-generated name via `pg_constraint` and adding a named `activities_activity_type_check` that includes `'bowling'`. The backfill converts legacy rows and clears the note only when it is exactly the marker, which matches the note's actual provenance: the old save path wrote `'Lawn Bowls'` as a pure type tag, never user content. 001_initial_schema.sql now agrees with the new constraint.

Two execution details the operator should check (possible): the DO-block loop drops *every* CHECK whose definition mentions `activity_type`, which is fine if 002 added none, but worth a `SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='activities'::regclass AND contype='c';` before running; and the backfill's `LIKE '%Lawn Bowls%'` predicate is the false-positive vector from the classification section.

The header states plainly that no deploy step applies the migration, which is the correct handling of the manual-execution requirement, but it creates the ordering dependency flagged in the summary: the front-end already writes `bowling` directly, so between deploy and the manual SQL run, saving a Lawn Bowls activity fails at the CHECK constraint. The failure is visible (the sheet shows a mapped error), not silent, but the feature is unusable in that window. Confirmed: app.js sets `activity_type: 'bowling'` unconditionally for the chip, and the modal's update path can re-type a legacy row to `bowling` on save.

### Client save path and edit modal

app.js now passes the chip's type straight through (`dbType = selectedType`) and always sends `notes: null` — behaviorally identical for every non-bowling type and the marker removal for bowling. The distance field remains available for bowling (`hasDistance` includes it), matching the modal.

The edit modal got the more delicate change. Opening a legacy `hike` + marker row re-types it in-memory to `bowling` so the correct tile is preselected; the type list gained `'Lawn Bowls'` with a proper label (otherwise the tile would read "Bowling"); and on save, a note that is exactly `'Lawn Bowls'` is dropped so the marker doesn't linger on a properly typed row. Distance and duration show for bowling (hidden only for pilates/sauna), and the walk-specific toggles stay hidden. The net effect is that editing a legacy row heals it into a first-class bowling row before the backfill even runs — again only if the migration has already loosened the CHECK.

### Display surfaces: overview, log list, icons

The overview's supporting-activities strip gained a `bowling` KUDOS entry labeled "Lawn Bowls" using the shared SVG. `log-progress.js` detects either encoding and shows `Lawn Bowls` with the same icon — this is the explicit requirement that legacy rows still display correctly before the backfill runs; the icon-class order was swapped so bowling wins over the walk classification for legacy rows. The SVG moved into a new `public/scripts/icons.js`, loaded first in index.html ahead of every consumer, replacing the duplicated inline string — the reuse the report's step 4 asked for. `.lp-dot-bowling` (purple `#6B46C1`) matches the pre-existing `.activity-icon.bowling` color, and the index.html chip needed no change beyond the icons.js script tag.

### Worker dashboard bucket

`handleDashboard` gained a `bowling_count` bucket fed by an `else if (isBowlingActivity(act))` branch placed after walk and pilates, so direct and legacy bowling rows land there and out of `other_activities`. Plain `hike` rows continue to fall into `other_activities` exactly as before — a pre-existing quirk of the dashboard's walk-only statistics, unchanged by this diff. The new key is additive; nothing in the front-end currently renders `bowling_count`, so it's groundwork rather than a user-visible change.

### Test coverage

The coder's recorded verification (per the commit message, not re-run here): `node --check` on all touched scripts, a module smoke test of progress.js asserting that both a legacy hike+note row and a direct bowling row classify as bowling, that walk and plain hike stay walking, and that `kudosSummary.bowling` counts 2; and a `wrangler dev` boot serving the new icons.js, overview.js, log-progress.js and main.css with 200s. The `/api/dashboard` 500 in local dev is attributed to missing Supabase secrets in the worktree, which matches the pre-existing environment setup and is plausibly out of scope.

Not tested: the actual UI flow of saving a Lawn Bowls session against a migrated database (impossible locally without a live Supabase), the edit-modal heal path on a real legacy row, the overview badge rendering end-to-end with a nonzero bowling count, and the migration itself (constraint drop loop and backfill) against the live table. These are all deferred to the manual migration and post-deploy verification, which is acceptable for this codebase's test posture but means the first real execution of 003 is also its first test.

</details>

<details>
<summary>File map</summary>

- `DelNorte/migrations/003_add_bowling_type.sql` — new migration: CHECK constraint replacement, legacy backfill, manual-execution note.
- `DelNorte/migrations/001_initial_schema.sql` — CHECK list and table comment include `bowling`.
- `DelNorte/public/scripts/app.js` — saves chip type directly; notes always null.
- `DelNorte/public/scripts/activity-modal.js` — bowling tile, legacy re-typing, marker-note clearing, field visibility.
- `DelNorte/public/scripts/icons.js` — new shared `lawnBowlsIcon` SVG.
- `DelNorte/public/scripts/pages/overview.js` — Lawn Bowls KUDOS badge entry.
- `DelNorte/public/scripts/pages/log-progress.js` — dual-encoding display detection; shared icon.
- `DelNorte/public/styles/main.css` — `.lp-dot-bowling` color.
- `DelNorte/public/index.html` — icons.js script tag.
- `DelNorte/src/progress.js` — `isBowlingActivity`, KNOWN_KUDOS_TYPES, kudosSummary shape, classification exclusion.
- `DelNorte/src/index.js` — `bowling_count` dashboard bucket; kudos JSDoc shape.

Full diff: `git -C <worktree> diff development...HEAD` (commit 17978f8).
</details>
