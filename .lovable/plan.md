## Goal
1. Trigger real push notifications on key domain events.
2. Replace CSV exports with structured multi-sheet Excel reports.

---

## Part 1 — Push notification triggers

Add a shared helper `deliverPushToUsers(supabase, userIds[], payload)` in `src/lib/push.functions.ts` (internal, not exported as server fn). Then wire triggers into existing server functions:

### Corrective programs
- **On assignment created** (`createCorrectiveAssignment`): notify the assigned player → "New corrective program assigned" → deep-link `/my-correctives/:id`.
- **On assignment completed** (status transitions to `completed` in progress recompute, or when `updateCorrectiveAssignment` sets status=completed): notify all users with `corrective.manage` permission → "Player X completed their corrective program".

### Attendance
- **On session records saved** (`saveAttendanceRecords` / mark endpoint):
  - For each record where `status ∈ {absent, late}` → push to that player's user → "You were marked absent/late for {session title}".
  - Also send one summary push to users with `attendance.manage` permission → "Attendance recorded for {session}: X present, Y absent, Z late" → link `/attendance/:id`.

### Injuries
- **On injury created** (`createInjury`): push all users with `injuries.manage` permission (admin/coach) → "New injury reported: {player} — {type} ({severity})" → link `/injuries/:id`.

### Wellness
- Already has scheduled reminders via notification schedules; keep existing behavior. Add on-demand admin trigger already in devices page.

### Helper details
- Look up user IDs for a permission via existing `role_permissions`/`user_roles` join (SQL RPC or select). Use a small helper `getUsersWithPermission(supabase, key)`.
- Player→user mapping via `players.profile_id`.
- All pushes use `urgency: "high"`.
- Failures logged, never block the primary write.

---

## Part 2 — Excel exports

Add `xlsx` dependency (`bun add xlsx`). Create `src/lib/xlsx-export.ts` with `downloadXlsx(filename, sheets: {name, rows}[])`.

Replace CSV export buttons with Excel exports on these pages:

### Attendance report (new page or enhanced dashboard export)
Add an "Export Excel" action on `attendance.index.tsx` (and/or `attendance.dashboard.tsx`) with date-range picker. Report contains multiple sheets:
- **Summary** — per player: total sessions, present, absent, late, excused, attendance %.
- **Present days** — rows: player, date, session title, type.
- **Absent days** — rows: player, date, session, notes.
- **Late days** — rows: player, date, session, notes.
- **Sessions** — rows: session date, title, type, counts.

Server function `exportAttendanceReport({ fromDate, toDate })` gathers data via existing tables.

### Injuries export
On `injuries.dashboard.tsx` replace CSV with Excel with sheets:
- **Summary** (KPIs)
- **All injuries** (player, type, body part, severity, status, injury_date, expected/actual return, days_lost)
- **Overdue RTP**
- **Upcoming RTP**
- **Incidence by position**

### Wellness export
On `wellness.dashboard.tsx` (if export exists) — sheets: Summary, Daily scores per player, Per-question breakdown.

### Corrective export
On `corrective-programs.dashboard.tsx` — sheets: Assignments overview, Completed, In-progress, Overdue, Compliance by player.

---

## Technical notes
- `xlsx` (SheetJS) works fully client-side; no server change needed for export generation.
- Data-fetching server fns return plain arrays; client composes sheets and calls `downloadXlsx`.
- Push helper is best-effort: wrap in try/catch, log, never throw to caller.
- All strings in English only (existing project rule).

---

## Files to add
- `src/lib/xlsx-export.ts`
- `src/lib/push-triggers.ts` (internal helpers)

## Files to edit
- `src/lib/push.functions.ts` — add `deliverPushToUsers`, `getUsersWithPermission`, `notifyPlayerByPlayerId`.
- `src/lib/corrective.functions.ts` — trigger on create/complete.
- `src/lib/attendance.functions.ts` — trigger on mark.
- `src/lib/injuries.functions.ts` — trigger on create.
- `src/lib/analytics.functions.ts` — new `exportAttendanceReport`, `exportInjuriesReport`, etc. (server fns returning row arrays).
- Dashboards: attendance, injuries, wellness, corrective — swap CSV button for Excel button with sheet composition.
- `package.json` — add `xlsx`.

Scope: no schema changes. All within TanStack server fns + client components.
