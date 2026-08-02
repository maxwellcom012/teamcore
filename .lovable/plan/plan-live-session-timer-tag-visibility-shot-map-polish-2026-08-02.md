# Plan — Live Session Timer, Tag Visibility, Shot Map Polish

Three separate changes: (1) real session timing for Attendance so sRPE/load is accurate, (2) hide/show tags in the tagging workspace, (3) shot map wording and arrow styling.

---

## 1. Attendance: live session timer replaces manual duration

### New flow

```text
New session (title, type, date, notes)      <- duration field removed
        |
        v
Attendance marking page (present/absent...) -> Save
        |
        v
"Start session now"  (floating button, visible app-wide)
        |
        v   records real start time
Running: elapsed counter + "Pause session" / "End session now"
        |
        v   computes duration from real elapsed time
Session report page (attendance summary + start/end time + minutes)
```

### Database

New migration on `attendance_sessions`:

- `started_at timestamptz`, `ended_at timestamptz`
- `live_state text` (`not_started` | `running` | `paused` | `ended`, default `not_started`)
- `accumulated_seconds integer default 0` — total counted time, excluding pauses
- `last_resumed_at timestamptz` — anchor for the currently running segment
- `duration_minutes` stays (it is what sRPE, ACWR, monotony and strain already read), but becomes **derived**: on End it is set to `round(accumulated_seconds / 60)`. No consumer of sRPE/load has to change.

Only one session may be `running` at a time; a partial unique index enforces that. Existing rows keep their manual `duration_minutes` and stay `not_started`, so historical load stays intact.

### Backend (server functions in `src/lib/attendance.functions.ts`)

- `startSession`, `pauseSession`, `resumeSession`, `endSession` — all `attendance.manage`, all compute time **server-side** from `now()` so a phone clock cannot inflate load.
- `getActiveSession` — returns the running/paused session for the floating widget.
- `SessionInput` loses `duration_minutes`; create/update stop writing it.
- `endSession` refuses to end with 0 elapsed minutes, and warns (not blocks) when no attendance record exists yet.

### Frontend

- `session-schema.ts` / `session-form.tsx`: remove the duration field and its helper text.
- `attendance.new.tsx`: after create, keep navigating to the marking page (unchanged), whose Save button now leads to "Start session now".
- New `<SessionTimerDock />` mounted once in the authenticated app shell:
  - mobile-first bottom sheet / floating pill, safe-area aware, thumb reachable;
  - visible only to users with `attendance.manage` and only when a session is not yet ended for today;
  - states: `Start session now` -> `Pause` + `End session now`;
  - under the button: start time (e.g. `Started 17:20`) and a live `MM:SS` / `1h 04m` counter that ticks locally and re-syncs from the server on focus/refresh, so a closed PWA does not lose time.
- `attendance.$id.index.tsx` becomes the session report: attendance table plus start time, end time, pauses, and total minutes. `End session now` navigates here.
- `attendance.$id.edit.tsx`: duration read-only, shown as measured time; an admin override stays available for sessions that were never timed.

### sRPE / Wellness verification

`srpe.functions.ts` already blocks submission when `duration_minutes` is null or 0 and computes `session_load = rpe x duration_minutes`; ACWR, monotony and strain build on `session_load`. So after this change the numbers become real instead of estimated. Verification pass: time a short session end-to-end, submit sRPE against it, and confirm session load, weekly acute/chronic ratio and monotony all recompute from the measured minutes; also confirm the sRPE reminder hook only targets sessions that actually ended.

---

## 2. Tagging workspace: hide/show tags on the pitch

Presentation-only, no data changes. On the pitch toolbar in the tagging workspace:

- an eye toggle: `Hide tags` / `Show tags` — hides every marker in one tap while keeping the timeline and counts;
- a `Dim` mode that renders older events at low opacity so only recent work stands out;
- a `Last N` control (e.g. last 10 / 25 / 50 / all) so a busy pitch stays readable;
- the existing per-category Layer Manager stays as the fine-grained control.

State lives in the workspace store next to the current `layers` state and persists per match.

---

## 3. Shot map

- Wording: for shot-type events the UI reads **On target / Off target** instead of Successful / Unsuccessful — in the tagging outcome buttons, event details, hover cards, legend and analysis panel. The stored enum values are unchanged, so history and all statistics engines keep working.
- Arrows: shot direction lines get a thin hairline shaft and a small, sharp arrowhead (matching the pass map refinement), so the box reads clearly when many shots overlap.

---

## Technical notes

- One migration, with GRANTs untouched (columns added to an existing table).
- Timer math is server-authoritative; the client only renders a counter.
- `duration_minutes` remains the single input for load maths, so no statistics engine, radar, or report code changes.
