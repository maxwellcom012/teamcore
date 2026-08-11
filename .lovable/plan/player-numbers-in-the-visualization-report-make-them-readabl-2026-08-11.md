# Player numbers in the visualization report — make them readable and explainable

The values themselves are correct: every row counts the actions this player was tagged for in this match. The problem is the presentation in the PDF player page — the three number columns are too narrow, so the headers collide into "AttOk%" and values run together ("19168 4%"). Nothing about the underlying counting changes.

## How the numbers should be read (and what the report will now say)

Each row is one action type, with three values:

- **Attempted** — how many times the player did this action (all outcomes).
- **Successful** — how many of those ended positively (pass reached a teammate, tackle won, duel won, shot on target, etc.).
- **Success %** — Successful ÷ Attempted.

A dash means the outcome is not tracked for that action, so no percentage exists (a touch, a shot in the box location count, a foul — these are "it happened" counts, not pass/fail counts).

Example from the current report: Passes 191 attempted, 168 successful, 84% — a high-volume, reliable distributor. Tackles 2 / 1 / 50% — low defensive volume, so the percentage is fragile and should not be read as a trend on its own.

## Changes to the PDF player page

1. **Fix the column layout** — wider numeric columns and full headers ("Attempted", "Successful", "Success %") that no longer overlap; the stat tables move to a single full-width column under the radar instead of being squeezed into a half-page column beside it, so labels and values keep breathing room.
2. **Small-sample marker** — rows with fewer than 3 attempts print the percentage in muted grey with a footnote note, so a "100%" on 1 action is not mistaken for a strength.
3. **Reading guide line** — a short one-line explanation of Attempted / Successful / Success % / "—" printed above the tables (replacing the current cramped abbreviation note), plus a note that percentages on very low volume are indicative only.
4. **Group order and titles** in a coach-facing order: Passing & Creation, Attacking, Defensive, Involvement — each group keeps a total-attempts badge so you can see where the player's workload sat.

## On-screen (Players tab)

Mirror the same wording and small-sample treatment in `player-stat-tables.tsx` so screen and PDF read identically. No layout rebuild there — the screen table already has room; it only gets the full headers, the reading guide line, and the low-volume muting.

## Technical notes

- `src/lib/match-report-pdf.ts`: change `playerStatTable` widths/headers, move the numbers stack out of the narrow side column, add low-volume styling and the guide text.
- `src/components/matches/maps/players/player-stat-tables.tsx`: matching headers, guide line, low-volume muting.
- No change to `src/lib/match-player-stats` counting, no database or schema change — the metrics and their definitions stay exactly as they are.
