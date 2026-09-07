# Sequence Event Map — Continuous Build-Up Path

## The problem

The sequence map currently draws each tagged action as its own separate arrow (its own start point to its own end point). Because of that:

- Actions with no recorded end point draw no line at all, so the build-up looks broken.
- The space between one action's end and the next action's start is left empty, so passes appear disconnected even when they belong to the same possession.
- The final situation (shot, ball lost, out of play) is not visually distinct from any other point.

## What it should look like

One continuous path for the whole possession: from wherever our team gained the ball, through every recorded touch in order, until the last situation — shot, interception/loss, or ball out of play. Same idea as the reference picture: small dots for touches, thin connected lines, a clear start marker, a clear ending marker, and a hover card showing outcome, match and minute.

## Changes

1. **Build one ordered path** instead of per-action arrows. Walk the sequence's actions in order and collect every available position (an action's start, then its end when recorded), skipping missing coordinates and collapsing duplicate consecutive positions.
2. **Draw the path as a connected chain.** Segments belonging to a recorded action (pass, carry, etc.) are solid; the link between two actions where nothing was recorded in between is drawn thinner and dashed, so an honest gap in the tagging is visible rather than faked as a pass.
3. **Direction shown once per action, not on every fragment** — small arrowheads on action segments only, so the map stays readable.
4. **Clear start and end markers.** Start ring where the possession began, and an ending marker styled by how the possession ended (shot/goal, lost, out of play, unclassified), with a short label.
5. **Hover/selection card** on each point: action type, outcome, player, and minute — clicking still selects the action and drives the existing video clip, unchanged.
6. **Empty and partial states**: when the possession has fewer than two usable positions, say so plainly instead of drawing a stray dot.

## Technical notes

- File: `src/components/matches/sequences/sequence-pitch-map.tsx` only (presentation). No engine, taxonomy, database, tagging or calculation changes.
- Coordinates keep the current handling: raw stored `x_start/y_start/x_end/y_end`, mirrored per period only via the existing orientation verdict, scaled into the shared `MapPitch` 150x100 space. Nothing invented for missing values.
- Path nodes are derived at render time from `sequence.event_ids` order plus `eventsById`; end-reason styling reads the existing `MatchSequence` end/outcome fields already exposed by the engine.
- Verification: typecheck, full test suite, production build.
