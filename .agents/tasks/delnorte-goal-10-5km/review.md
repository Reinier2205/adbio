# Foundation weekly walking goal lowered from 12 km to 10.5 km (v2)

This pass re-reviews the goal change after the follow-up commit that aligned the `.kiro/specs/phase-dashboard` spec documents with the implementation. The Foundation phase's weekly walking-kilometre goal (Goal 1a) is now 10.5 km across the whole stack: the server-side progress calculator (`src/progress.js`), the overview goal card, the training-plan page's goal list and scoring formula, the phase `weeklyStructure` string in the client config, and the SHALL requirements and design docs. The per-session 5 km aim, the 10 km long-walk threshold, and the Expansion/Specific-prep thresholds (20 km etc.) are unchanged. The previous review's blocking finding (stale spec documents) is fixed; its boundary-semantics question is resolved by the coder's recorded decision and smoke test.

**Watch for:** nothing blocking. The remaining boundary note below is informational and consistent with the base branch's own semantics.

**Verdict**: APPROVED

## High-level view

The threshold substitution is complete. A search across `src/`, `public/`, and the spec docs finds no remaining reference to the 12 km weekly goal; the only surviving "12 km" string is the hill-walk example inside the goal-overlap rule in `requirements.md`, which is an unrelated illustration and was correctly left alone. Unrelated uses of the number 12 (phase end date `2026-12-31`, a `12px` font size in the admin HTML) are untouched.

The prior review flagged that the spec documents still stated 12 km; the follow-up commit updates the Foundation description, `weeklyStructure`, the Goal 1a definition in `requirements.md`, and the week-sum rule in `design.md` to 10.5 km, so spec and implementation now agree.

The prior review's boundary question ("more than" vs "at least") is resolved: the follow-up commit's recorded verification pins the exact boundary — a 10 km week fails, an 11 km week passes, and exactly 10.5 km passes — which is the same `>=` convention the old "more than 12 km" goal used. The follow-up commit message also corrects the first commit's ">10.5 km" wording to `>=`.

<details>
<summary>Issues (1)</summary>

1. **No committed test for the Goal 1a boundary** — the `>=` 10.5 boundary (10 km fails, exactly 10.5 passes) is verified only by the smoke test recorded in the commit message; there is no automated test for `calcPhase1`. Add a small unit test pinning the 10 km / 10.5 km / 11 km cases so a future threshold change can't regress silently. (likely)

</details>

<details>
<summary>Details</summary>

### Test coverage for the goal math

The recorded verification (not re-run, per instructions) covers `node --check` on the touched files and a goal-math smoke test: an 11 km week qualifies, a 10 km week fails, exactly 10.5 km qualifies, Goals 1b/1c/1d behave as before, and the empty-phase label reads the new threshold. That smoke test pins the boundary the previous review questioned, which resolves it — but it lives only in the commit message. No automated test suite exists for `calcPhase1` (likely, confirmed by the absence of test files touching `progress.js`), so the boundary behavior currently rests on a recorded manual run. A small committed unit test covering the 10 km / 10.5 km / 11 km week cases would lock the semantics in.

The follow-up commit also corrects the first commit's ">10.5 km" wording to `>=`, and the retained 12 km hill-walk example in `requirements.md`'s goal-overlap rule is an unrelated illustration, correctly left unchanged.

</details>

<details>
<summary>File map</summary>

- `DelNorte/src/progress.js` — Goal 1a comparison lowered to `>= 10.5`; labels in calc and zero-result paths; doc comment.
- `DelNorte/public/scripts/pages/overview.js` — Goal 1a card title in both the fallback and populated card.
- `DelNorte/public/scripts/pages/training-plan.js` — Foundation walking goal line and progress-formula list entry.
- `DelNorte/public/scripts/config.js` — Foundation `weeklyStructure` string.
- `DelNorte/.kiro/specs/phase-dashboard/requirements.md` — Foundation description, `weeklyStructure`, and Goal 1a criteria updated to 10.5 km.
- `DelNorte/.kiro/specs/phase-dashboard/design.md` — Goal 1a week-sum rule updated to 10.5 km.

Full diff: `git -C .../goal-10-5km diff 17978f8...HEAD` (base 17978f8, development tip).
</details>
