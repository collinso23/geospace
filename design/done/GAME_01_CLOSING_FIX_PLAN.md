# Fix: the shadow says when a path is too close to call (rules v28)

> **Status (2026-11-12):** built, rules v28. Saved as
> `~/.claude/plans/closing-test-fix.md` and copied to `design/done/GAME_01_CLOSING_FIX_PLAN.md` (if the
> two differ, the newer wins).

## Context

**Two locked rhythms gave good readings that were wrong.** The investigation (2026-11-12, recorded
in `design/done/GAME_01_FAMILIES_PLAN.md` › *Decided and found after step 2*) found the cause in the
shadow's closing test. That test decides whether a flow's path "closes" or "never repeats" from its
closest self-repeat: 0.05 is the line.
- **Why the reading was wrong:** a reading adds a little measurement noise. The noise always pushes
  upward and has no limit, and nothing grades a reading weak when it sits within that noise of the
  line.
- **Why only the rhythms:** their 60 s trail still held their falling into step, which put them right
  on the line.
- **This breaks a pillar:** "a good reading never misleads" (pillar 2).

**Measuring the game's own flows for this fix found more** (2026-11-12, 30–60 moments per drive
value):
- **The ring of 5 isn't always chaotic.** The Lorenz-96 ring of 5 draws its drive F from 7.6–8.4,
  inherited from the old catalogue's natural variation. From F 7.6 to 7.8 it is a periodic window,
  a closed loop (λ ≈ 0). At 7.85–7.9 it nearly repeats most of the time. From 7.95 to 8.25 it
  sometimes dips under the line. From 8.35 to 8.7 it stays cleanly chaotic (λ 0.6–0.8).
- **The operator chose to move its range to 8.35–8.7** (2026-11-12). That is narrower than today:
  8 values on the grid instead of 17.
- **Chaotic paths come back on themselves now and then** (ring 5 at 8.05–8.2, ring 6 at 7.8: one
  moment in 30). A clean "closes" beside a clean chaotic probe is then called a contradiction (my
  rule from step 1, `classify.ts` `contradiction`), and it isn't one: a chaotic path can come back
  near itself for a while.

## Build (one commit, rules v28)

1. **A bounded error and a "too close to call" band** (`src/sim/instruments/projection.ts`
   `readShadow`):
   - **Constants:** `REPEAT_LINE = 0.05` and `NOISE_BOUND = 3` (in σ), both exported. The 0.05
     literals use the line, including `scripts/clarity-survey.ts` and `tests/puzzle.test.ts`.
   - **The error is bounded:** `residual += min(3, |N(0,1)|) · σ`, with σ = 0.01·(2 − quality) as now.
     This is one draw, as before, so no stream shifts.
   - **The close call:** a reading is a close call when
     `residual > REPEAT_LINE && residual − 3σ ≤ REPEAT_LINE`. Its true value could then be on either
     side of the line.
   - **Below the line, nothing can be flipped.** The error only adds, so a reading under 0.05 is
     always truly under it. With the error bounded, a reading above the band is always truly above.
   - **What it returns:** `ShadowReading` gains `closeCall: boolean`. It stays sim-side, out of the
     protocol; the reason says it.
2. **Grading** (`src/sim/evidence.ts` `captureReasons`):
   - **The new reason:** a new `closeCall` argument gives a flow the reason "the path almost closes:
     too close to call whether it returns from this reading — another moment or view can settle it".
   - **Callers:** `world.ts` `capture` and `labTruth.ts` pass `sr.closeCall`.
   - **The survey** already moves on after a weak capture (deep), so it keeps looking.
   - **`endSurvey`** (`world.ts:895`): when the views ran out but the clearest was clear, it says "no
     good reading … kept the clearest", not "no clear view".
3. **No false contradiction** (`src/sim/classify.ts` `contradiction`):
   - **Dropped:** "a clean shadow that closes beside a clean chaotic probe". The probe decides chaos,
     as `classify` already does (`chaotic-flow` when the regime is chaotic).
   - **Kept:** rigid and chaotic at once.
4. **The ring of 5's drive** (`src/content/recipes.ts`):
   - **The new range:** `CLASSIC.ring5.numbers.F` becomes `[8.35, 8.7]`.
   - **The natural-variation comment** says why: a periodic window below about 7.9, near-repeats
     near 8.
   - **Left as they are:** the ring of 6 (always chaotic, rare dips), `FIXTURE_01`'s hand-placed ring
     (F 8, chaotic) and the scenario files.
5. **Tools and tests:**
   - **`scripts/clarity-survey.ts` and `tests/puzzle.test.ts` `survey`:**
     - a view counts as good when it is clear **and** not a close call;
     - good-wrong counts good views only;
     - the survey prints each flow's share of close calls.
   - **`tests/puzzle.test.ts`:**
     - "a good reading never reads a path wrong" for every flow in the recipe;
     - plus the lab's two locked rhythms (rhythms 2, w 0.2 and 0.3, K 0.215), the case that misread.
       Their close calls at the settling moment are now weak, and good-wrong is 0.
   - **New test (`tests/puzzle.test.ts`):** the bounded error. Over many views and qualities down to
     0.5, the loop never gives a good "never repeats", and a reading is never more than 3σ above the
     truth.
   - **`tests/variation.test.ts`:** every drive on the ring of 5's grid is chaotic (λ > 0.1), not
     only three seeds.
   - **`tests/facets.test.ts`:** a clean "closes" beside a clean chaotic probe now reads as a chaotic
     attractor, not inconsistent.
   - **Golden:** the v28 entry.
6. **Docs:**
   - `docs/INSTRUMENTS.md`:
     - the continuous shadow's good grade also needs "not too close to call";
     - the bounded error;
     - the recipe table's ring of 5 at F 8.35–8.7;
     - "Inconsistent" keeps only rigid and chaotic.
   - `README.md` is unchanged.

**Not in this fix:** starting a rhythms body's trail after it locks. The game doesn't draw rhythms
(they were 91% clear), and with the band their near-line readings are already honest. Revisit if
rhythms join a recipe.

## Records
- The brainstorm: its pin and the findings.
- This plan's Progress note and its copy.
- Memory.

## Reused
- `periodicityResidual` and `readShadow` (`projection.ts`).
- `captureReasons` (`evidence.ts`).
- `lyapunovBenettin` (`instruments/dynamicsProbe.ts`).
- The clarity survey.
- The scratch replay of the 7 misreadings: `rhythmsProbe.ts` in the scratchpad.

## Verification
- **Checks:** `npm run check`, with all tests and golden v28.
- **The clarity survey:** good-wrong 0 for every recipe entry. Every flow's close-call share is
  reported; it should be small for the nine, given their margins.
- **The scratch replay of the rhythms** (`rhythmsProbe.ts`): the 7 readings at the settling moment
  are now close calls (weak), and none are good and wrong.
- **No browser check:** nothing changes on screen but a reason's words, which the tests cover.

## Progress (2026-11-12)

Built in one commit through the pre-commit hook (430 tests; golden v28 = 31473001), after the records
(eda80f1). Nothing pushed.

| Part | Commit |
|---|---|
| The investigation, the decisions after step 2, and this plan | eda80f1 |
| The fix: bounded error, close calls, no false contradiction, the ring of 5's drive (rules v28) | 2fba72f |

**Checked:**
- **The replay of the rhythms** (`rhythmsProbe.ts` in the scratchpad): the 7 readings at the
  settling moment (true 0.041, read 0.051 to 0.068) are now all close calls, graded weak; good and
  wrong: 0.
- **The clarity survey:** good-wrong 0 for every recipe entry, and the nine's close calls 0%, so the
  fix costs today's puzzles nothing. Clear views: 24-cell 41%, tesseract 36%, 16-cell 29%, 5-cell
  30%, ring of 5 28% (at its new drive), ring of 6 41%, torus 25%, faint torus 24%, loop 46%,
  rectified tesseract 24%.
- **New tests:** the locked rhythms never give a good wrong reading; the loop never reads "never
  repeats" good at any quality down to 0.5, and a reading is never more than 3σ above the truth;
  every drive the ring of 5 can draw is chaotic (λ > 0.1); a path that closed beside a chaotic probe
  is a chaotic attractor.
- **No browser check,** as planned: only a reason's words change on screen.
