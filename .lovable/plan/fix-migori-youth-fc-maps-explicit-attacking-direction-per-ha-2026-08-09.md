# Fix: MIGORI YOUTH FC maps + explicit attacking direction per half

## What is actually happening

The tagging in that match is fine — all 17 shots (2 in the first half, 15 in the second, plus the goal) are stored with valid coordinates. The problem is the **assumed attacking direction**, not the tagging.

Confirmed from the data:

```text
match              period        shots  avg finish x
COMBINED FC        first_half     25      95   (attacked right)
COMBINED FC        second_half    12       1   (attacked left)
KPR FC             first_half     13      98
KPR FC             second_half    23       1
MIGORI YOUTH FC    first_half      2       0.7 (attacked LEFT)
MIGORI YOUTH FC    second_half    16      96   (attacked RIGHT)
```

Every earlier match was tagged "right in the first half, left after the swap". MIGORI was tagged the other way round — exactly as you described. The visualization layer hardcodes the old assumption (mirror the second half, leave the first half alone), so for MIGORI all 16 second-half shots get pushed into our own half and the Shot Map, which frames the attacking half, comes out empty. The one first-half arrow you can see sits in the wrong penalty box for the same reason.

Side note on your screenshot: "This period only" was on with the selector at 1st Half, so only the 2 first-half events were in scope there anyway.

## The fix — two parts

### 1. Per-match, per-period direction that we store, not guess

Add an attacking-direction setting on the match itself: for each period (1st half, 2nd half, ET1, ET2) we record whether our team attacked **left** or **right** on the tagging canvas.

- MIGORI YOUTH FC is set to: 1st half = left, 2nd half = right.
- All existing analysed matches are set to their real values (1st half = right, 2nd half = left), which keeps them looking exactly as they do today.
- Anything not set falls back to auto-detection (see below), so nothing breaks for future matches.

A small "Attacking direction" control appears in the Match Visualization toolbar and in the Tagging Workspace period selector, showing the direction for the current period with a left/right toggle. Changing it instantly re-orients every map, the analysis and the PDF report — no re-tagging.

### 2. Auto-detection as the default

When a period has no stored direction, we derive it from the events: the average finishing point of our shots/goals in that period decides the side; if there are no shots we use the average direction of our forward passes; if that is still inconclusive we take the opposite of the other half (halves always swap). This makes freshly tagged matches correct without the analyst touching anything, and the toggle is there to override it.

Both paths end at the same convention every map already expects: **our team always attacks to the right**.

## What this corrects for MIGORI

- Shot Map, box entries, touches-in-box, channel maps, heatmaps and the pass network all land on the correct side of the pitch for both halves.
- The tactical analysis text and its numbers (attacking channels, box entries, defensive channels) are recomputed from the corrected orientation.
- PDF report maps and the player "My Stats" maps follow automatically — they use the same normalization step.
- The 1–0 score and the stored events themselves are untouched; only presentation orientation changes.

## Technical notes

- **Database:** add `attack_direction jsonb` (nullable) on `public.matches`, holding e.g. `{"first_half":"left","second_half":"right"}`. No new table, no RLS change (existing match policies cover it). Backfill: MIGORI as left/right, the other analysed matches as right/left.
- **Orientation resolver:** replace the fixed `FLIPPED_PERIODS` set in `src/components/matches/maps/map-engine/orient-events.ts` with `resolveOrientation(events, stored?)` returning `Map<period, boolean /* mirror */>`; `orientEvents(events, stored?)` keeps its shape so `visualization-workspace.tsx`, the report capture path and `my-match-maps.tsx` need only pass the stored value through. Pure presentation — never writes back to events.
- **UI:** direction toggle in the visualization toolbar and the tagging workspace period bar, persisted through a small `setMatchAttackDirection` server fn in `src/lib/matches.functions.ts` (staff-only, same permission gate as match editing), with query invalidation on the match detail key.
- **Player maps:** `my-match-maps.tsx` receives a single player's events, so auto-detection there must rely on the stored value first; the fallback chain handles thin samples and leaves a period unmirrored only when genuinely undecidable.
- **Tests:** unit coverage in `src/tests/unit/` for legacy right/left, MIGORI-style left/right, stored-value precedence over detection, and a period with no shots resolving via its sibling.
