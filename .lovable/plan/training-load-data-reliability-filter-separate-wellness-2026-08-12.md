# Training Load: Data Reliability Filter + Separate Wellness

Two goals: (1) only trust load graphs when a player actually has enough days answered, (2) keep the training-load graph fully separate from the wellness survey graph.

## 1. Data-quality score per player

For every player we compute, over the last 28 days:

- **Days with an expected session** (they were marked present/late in attendance).
- **Days answered** (an sRPE submission exists for that day).
- **Compliance %** = answered / expected.
- **History span** = days between first and most recent submission.
- **Weeks covered** = ISO weeks with at least 2 answered sessions.

From that, each player gets one badge:

| Badge | Meaning | Rule |
| --- | --- | --- |
| Ready | Graph can be trusted for ACWR / Monotony / Strain | span >= 21 days, weeks covered >= 3, compliance >= 80% |
| Partial | Trend visible, numbers still moving | span >= 14 days and compliance >= 50% |
| Insufficient | Do not read the graph | anything below that |

Rules are read from one shared file so the thresholds can be tuned in one place later.

## 2. Filter on the Training Load page

- New toggle above the player table: **Ready data** (default) / **All players**.
- Each row shows a compliance column (`answered / expected · %`) and the badge.
- KPI cards (team avg acute / chronic / weekly) are computed from the currently filtered set, with a caption saying how many players are included and why.
- "Insufficient" rows, when shown, are dimmed and their ACWR / Monotony cells render `—` instead of a misleading number.

## 3. Player page: separate the two graphs

On the player profile (and My Stats) the load card and the wellness card become clearly independent:

- The **Training load** card keeps only load data: daily load, weekly load, ACWR, Monotony, Strain, recent submissions — nothing wellness-derived.
- A reliability banner at the top of the load card states the badge, days answered vs expected, and when the graph becomes trustworthy (e.g. "9 more days of answers needed").
- If the player is **Insufficient**, the derived risk numbers (ACWR / Monotony / Strain / risk badge) are hidden and replaced by that banner; the raw daily/weekly bars still render so you can see what exists.
- The **Wellness** card stays its own card with its own graph and its own answer-rate line. Combined load × readiness analysis stays where it already lives (Player State), so no mixing on this page.

## Technical notes

- `src/lib/srpe.functions.ts`: extend `getTeamLoadDashboard` and `getPlayerLoadAnalytics` to also read `attendance_records` + `attendance_sessions` (present/late, not deleted) for the same 28-day window and return a `data_quality` object per player/row. Team dashboard already fetches in one pass; add one more parallel query, no extra round trips per player.
- New `src/lib/load-reliability.shared.ts`: thresholds plus `classifyLoadData()` used by both server and UI, so table badge and card banner never disagree.
- `src/routes/_authenticated/training-load.index.tsx`: reliability toggle, compliance column, KPI recompute from filtered rows.
- `src/components/analytics/load-analytics-card.tsx`: reliability banner, suppress derived metrics when insufficient, remove any wellness wording.
- No schema changes; all of this is derived from existing `srpe_submissions` and attendance tables.
