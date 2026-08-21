# Visualization panel: fix Shot Map analytics

## The short answer

No, this is not normal. The right-hand panel does not know which map you are looking at — it only knows the map's *category*. Shot Map and Touches in Box are both `attacking`, so both get the exact same set of stat blocks (Shooting + Attacking Volume + Pitch Zones). That is why the two screenshots look almost identical.

On top of that, two numbers inside the Shot Map panel actually contradict each other:

- `Inside box 15` / `Outside box 7` — counted from where the shot was **taken** (start point).
- `Touches in box 22` — counted from the **end** point, and a shot's end point is the goal mouth, so every shot is "in the box". Same for `Final third actions 22`.
- `Pitch Zones` uses start points (Final third 22 · 100%), while `Final third actions` right above it uses end points — two different definitions in one panel.

So: the Shooting block is correct; the Attacking Volume block is meaningless on a Shot Map, and the "in box / final third" rows there are inflated by shot end points.

## What to change

1. **Make the panel map-aware, not just category-aware**
   - Shot Map (and other shot-based views): show `Shooting` + a shot-location block (Inside box / Outside box / Avg. distance, all from the shot origin). Drop `Attacking Volume` entirely — "touches in box" is not a shooting statistic.
   - Touches in Box / touch-volume maps: show `Attacking Volume` (actions shown, touches in box, dribbles) and drop the `Shooting` block, which describes a different event set than the one drawn.
   - Other attacking maps keep today's behaviour minus the inconsistencies below.

2. **One point definition per panel**
   - Use the same point the map draws (the existing `touchPoint` helper) for every zone/box row in a given panel, and label the rows accordingly.
   - Shooting rows always use the shot origin; volume/zone rows always use the drawn touch point. No mixing inside one block list.

3. **Label the rows so they can't be misread**
   - `Inside box` → `Shots inside box`, `Outside box` → `Shots outside box`.
   - `Final third actions` → keep, but computed the same way as the `Pitch Zones` final-third row so the two never disagree.

## Technical notes

- All work sits in `src/components/matches/maps/center/viz-stats.ts` (`buildStatBlocks` already receives `mapId`, currently used only for the channel maps — extend the same mechanism to shot/touch maps).
- Geometry helpers in `src/components/matches/maps/map-engine/pitch-geometry.ts` stay as they are; the fix is which helper each row calls.
- Presentation only: no schema change, no tagging change, no analytics-engine change. The pitch rendering itself is untouched.
- Existing rule kept: opponent-side events are situations against us, so box tests stay side-aware via `inBoxForSide`.

## Out of scope for now

The second screenshot's other maps (pass/defensive/set-piece panels) are not changed in this pass. If you also see wrong numbers there, tell me which map and I will extend the fix.
