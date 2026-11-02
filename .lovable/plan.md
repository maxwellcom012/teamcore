# In Possession visual upgrade

Goal: better-looking, modern analysis in Passing and Attacking, with no duplicated or conflicting numbers. Every new view reads from the existing canonical engines (`src/lib/team-passing/analysis.ts`, `src/lib/team-attacking/analysis.ts`); presentation code never recalculates outcomes, xG or zones.

## 1. Pass Sonars (Passing tab)
- New view: one sonar per pitch zone showing pass direction (8 angle sectors), volume (wedge length) and completion (wedge colour).
- Built from the same located, own-team pass records already used by the 15-zone map, so totals match exactly.
- Replaces the old zonal flow arrows view only if it shows the same information; the 15-zone map stays.
- Second-half coordinates use the existing normalization (our team attacks right).

## 2. Box Entries & Cutbacks map (replaces Dangerous Passes map)
- One final-third map: entry type (through ball, cross, cutback, carry) and result (chance, shot, lost).
- Cutback = a pass from the byline zone back into the box — derived only from stored start/end points; passes without end points are counted and disclosed, never guessed.
- Uses the touch point the filter tests (project rule for box maps).
- `dangerous-passes-map.tsx` is retired after the new map reproduces its counts; the dangerous-possessions metric is untouched.

## 3. Goal-face view (Attacking tab, beside the shot map)
- 2D goal frame showing where shots ended, with existing ShotGlyph styling and result colours; xG and percentages preserved.
- Only shows shots with a recorded goal-mouth location; otherwise an honest "not recorded" note with the count. No invented placements.

## Safeguards
- Our-team-only scope; no opponent team analysis.
- Shared filters continue to drive all views.
- Existing page numbers, parity and legacy baseline tests must still pass unchanged.

## Technical details
- New pure helpers: `src/lib/team-passing/sonar.ts`, `src/lib/team-passing/box-entries.ts`, `src/lib/team-attacking/goal-face.ts`, each fed by existing engine output.
- New components under `src/components/team-passing/` and the attacking view; wire into `team-passing-view.tsx`.
- Tests: sonar totals equal 15-zone totals; box-entry counts equal old dangerous-pass counts for shared categories; cutback rule; goal-face excludes unlocated shots. Run with parity + legacy suites.
- Browser check on desktop and mobile with real match data.
