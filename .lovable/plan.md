# Fix: MIGORI YOUTH FC shots missing from the maps

## What is actually happening

The tagging in that match is fine — all 17 shots (2 in the first half, 15 in the second, plus the goal) are stored with valid coordinates. The problem is the **attacking direction**, not the tagging.

Confirmed from the data:

```text
match              period        shots  avg finish x
COMBINED FC        first_half     25      95   (attacking right)
COMBINED FC        second_half    12       1   (attacking left)
KPR FC             first_half     13      98
KPR FC             second_half    23       1
MIGORI YOUTH FC    first_half      2       0.7 (attacking LEFT)
MIGORI YOUTH FC    second_half    16      96   (attacking RIGHT)
```

Every earlier match was tagged "right in the first half, left after the swap". MIGORI was tagged the other way round. The visualization layer hardcodes the old assumption: it mirrors the second half and leaves the first half alone. For MIGORI that pushes all 16 second-half shots into our own half (and mirrors them vertically), so the Shot Map — which frames the attacking half — shows an empty pitch. The single first-half arrow you do see sits in the wrong penalty box for the same reason.

Secondary detail in your screenshot: "This period only" is active and the period selector is on 1st Half, so even correctly-oriented maps would only show the 2 first-half shots. That is working as designed, just worth knowing.

## The fix

Stop assuming which half is mirrored and detect it per match, per period, from the events themselves:

1. For each period present in the match, measure where our shot/goal finishes land on average.
2. If that average is in the left half of the pitch, mirror that period; otherwise leave it. Result: every period is normalized to "we attack to the right", regardless of how the analyst tagged it.
3. When a period has no shots to measure, fall back to the direction of our forward passes in that period, and if that is still inconclusive, to the opposite of the other period's direction (halves always swap).

This makes the existing matches behave exactly as they do today and fixes MIGORI without touching any stored data.

## Where it applies

The same normalization already feeds the Visualization Center, the PDF report capture, and the player "My Stats" maps, so all three are fixed at once.

## Technical notes

- Replace the fixed `FLIPPED_PERIODS` set in `src/components/matches/maps/map-engine/orient-events.ts` with a per-match orientation resolver: build a `Map<period, boolean>` from the raw event array (shot/goal `x_end` mean, then forward-pass `x_end - x_start` mean, then complement of the sibling period), and mirror x/y per event using that map. Keep it pure and presentation-only — no writes, no migration.
- `orientEvents(events)` keeps the same signature, so `visualization-workspace.tsx` and `my-match-maps.tsx` need no changes. `my-match-maps` passes only one player's events, so the resolver must tolerate small samples — the fallback chain covers that; where a period is genuinely undecidable it stays unmirrored.
- Add unit coverage in `src/tests/unit/` for three cases: legacy (first half right / second left), MIGORI-style (reversed), and a period with no shots resolving via its sibling.
