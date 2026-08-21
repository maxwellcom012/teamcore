# Attacking direction: one source of truth in the Tagging Workspace

## What the setting is for

Events are tagged on raw video coordinates, so the side we attack depends on the camera and the half. Every map, the tactical analysis text, the PDF report and the player "My Stats" maps assume one convention: **our team always attacks to the right**. The attacking-direction setting is what tells the app which periods to mirror. Without it the app guesses from the data.

So yes, it has real value — but today it is editable in two places (Tagging Workspace *and* the Visualization toolbar) and it is not validated, which is exactly why results look unscientific.

## What is wrong right now (verified against the database)

Stored values per match, next to the average finishing x of our own shots per period:

```text
match                 stored                          1st half shots   2nd half shots
MIGORI YOUTH FC       first=left, second=left          2  @ x=1          19 @ x=93
NAKURU BUCKS          first=left, second=(missing)    17  @ x=4           7 @ x=96
NAKURU COMBINED FC    first=left, second=(missing)     8  @ x=4          16 @ x=97
COMBINED FC           first=right, second=left        34  @ x=92         14 @ x=5
BISHEMA FC            first=right, second=left         -               20 @ x=5
KPR FC                first=right, second=left        13  @ x=98        23 @ x=1
SHABANA BLACK         (none)                          16  @ x=6          8 @ x=94
SHABANA WHITE         (none)                          10  @ x=94         9 @ x=3
```

Two concrete defects:

1. **MIGORI YOUTH FC is stored as left in both halves** — physically impossible; halves always swap. Its second half (shots at x=93, i.e. attacking right) is being mirrored into our own half, so that half's maps are wrong.
2. **Half of the matches have a partial or empty setting**, so the app silently falls back to auto-detection. The analyst cannot tell, from the visualization screen, whether what he sees is his decision or a guess.

## The fix

### 1. The analyst decides in the Tagging Workspace only

- Keep the direction control in the Tagging Workspace, but make it a proper, explicit control: both halves visible at once (1st half / 2nd half, plus ET when tagged), each showing **Set: left/right** or **Not set — auto**, and saved on the match.
- **Remove the editable toggle from the Visualization toolbar.** In its place, a read-only status strip showing the direction used per period and its origin (*Set by analyst* / *Auto-detected*), with a link "Set in Tagging Workspace" for staff who can edit. Nothing about the analysis can be changed from the results screen.

### 2. Enforce the physical rule: halves swap

- Setting one half automatically sets its sibling to the opposite direction (1st↔2nd, ET1↔ET2). Selecting "left" for both halves becomes impossible.
- Server-side validation rejects a payload where two sibling periods have the same direction, so no future match can end up in MIGORI's state.

### 3. Make guessing visible, not silent

- When a period has no stored value, the visualization strip labels it *Auto-detected* in amber, and the Tagging Workspace shows a "Confirm direction" nudge for that period. Auto-detection stays as the fallback (so nothing breaks), but it is never presented as an analyst decision.

### 4. Correct the existing matches

Backfill the stored setting from the real data for every analysed match, so all current results are scientifically correct and no longer depend on detection:

```text
MIGORI YOUTH FC        1st = left,  2nd = right   (fixes the broken half)
NAKURU BUCKS           1st = left,  2nd = right
NAKURU COMBINED FC     1st = left,  2nd = right
SHABANA BLACK          1st = left,  2nd = right
SHABANA WHITE          1st = right, 2nd = left
COMBINED FC / BISHEMA FC / KPR FC   unchanged (1st = right, 2nd = left)
```

## Effect

- Shot maps, box entries, touches-in-box, channel and pressing maps, heatmaps and the pass network all land on the correct side in both halves, for every match.
- The tactical analysis text and its numbers are recomputed from the corrected orientation.
- PDF report and player "My Stats" maps follow automatically — they consume the same stored setting.
- Stored events and match scores are untouched; only presentation orientation changes.

## Technical notes

- `src/components/matches/maps/center/attack-direction-toggle.tsx`: split into an editable control (tagging) and a read-only `AttackDirectionStatus` strip (visualization). Sibling-swap logic lives in the editable component's `flip`.
- `src/components/matches/tagging/tagging-workspace.tsx`: pass all tagged periods instead of `[state.clock.period]` so both halves are settable from one place.
- `src/components/matches/maps/visualization-workspace.tsx`: drop the local `direction` state setter; `attackDirection` becomes read-only input to `orientEvents` / `resolveOrientation`.
- `src/lib/matches.functions.ts` → `setMatchAttackDirection`: add sibling-conflict validation in `inputValidator`; keep the existing staff permission gate.
- `src/components/matches/maps/map-engine/orient-events.ts`: unchanged resolution order (stored → detect → sibling → right); expose the origin (`stored` vs `auto`) per period for the status strip.
- One data migration `UPDATE public.matches SET attack_direction = ...` for the seven matches above. No schema change.
- Tests in `src/tests/unit/orient-events.test.ts`: add sibling-swap enforcement and origin reporting cases.
