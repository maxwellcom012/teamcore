# Phase 2E — Custom Assignment Mode

## Goal

Add a second assignment workflow that lets staff pick individual exercises directly, without first authoring a Program. The existing Program-based workflow, Recommendations Engine, Program Builder, and Exercise Library stay intact.

## Key constraint (schema)

`corrective_assignments.program_id` is `NOT NULL`, and `corrective_assignment_progress.program_exercise_id` is `NOT NULL`. To reuse the existing structures without a schema change, a Custom assignment silently creates a backing "custom" program record (hidden from the Programs list by default) that owns the selected exercises. Optionally, staff can promote it into a normal Program.

## Deliverables

### 1. Server (`src/lib/corrective.functions.ts`)

- New: `createCustomAssignment({ player_ids, exercises: [{ exercise_id, day? }], start_date, end_date, injury_id, notes, save_as_program?, program_name?, confirm_duplicate? })`
  - Requires `corrective.manage`.
  - Creates ONE backing program: `name = program_name ?? "Custom · <date>"`, `is_template=false`, `is_active=save_as_program`, `tags=['custom']` or `['custom','saved']` when saved.
  - `total_weeks` derived from `max(day)/7` rounded up (min 1).
  - Inserts one `corrective_program_exercises` row per selected exercise:
    - `day = payload.day ?? 1` (staff-supplied day number; free field — default 1).
    - `week = ceil(day / 7)`, adjusted `day = ((day-1) % 7) + 1`.
    - `sort_order = index`; defaults copied from the exercise.
  - Runs the existing duplicate-active-assignment check when `injury_id` is set (same `confirm_duplicate` flow).
  - Inserts one `corrective_assignments` row per player, seeds progress via `seedProgressForAssignment`, and dispatches the `corrective.assigned` notification — identical to the program-based path.
  - Returns `{ assignment_ids, program_id }`.

- New: `getRecommendedExercises({ injuryId, phase? })`
  - Reuses `severityToLevel` + `synonymsFor` from `corrective.recommendations.ts`.
  - Base score from body-area / injury-type / synonym matches against `body_area`, `name`, `description`, `tags`.
  - **Phase-aware bonus** (advisory only): if `phase` in `{'early','mid','late'}` is provided, exercises whose `tags` include the same phase tag get a strong bonus and appear first; other exercises keep their base score. If no phase is supplied, phase is ignored.
  - Adds a reason chip like "matches rehab phase: early" when the bonus applies.
  - Returns top ~20 with `{ exercise_id, score, reasons }`.

- `listPrograms` gets an optional `excludeCustom` filter (default `true` for the Programs list); assignment detail still opens custom programs by direct id.

### 2. Taxonomy (`src/lib/corrective.taxonomy.ts`)

- Add `REHAB_PHASES = ['early','mid','late']` and include them in `TAG_SUGGESTIONS` so staff can tag exercises with a phase from the library UI (no schema change; tags are free text).

### 3. Query keys (`src/lib/query-keys.ts`)

- Add `qk.corrective.exerciseRecommendations(injuryId, phase)`.
- Existing `qk.corrective.all` invalidation continues to cover both flows.

### 4. UI (`src/routes/_authenticated/corrective-programs.assignments.tsx`)

Refactor the New Assignment dialog into two Radix `Tabs`:

- **Tab A — "Assign Existing Program"**: current form unchanged (program select + program recommendations).
- **Tab B — "Build Custom Assignment"**: new UI
  - Injury select (shared state with Tab A).
  - Rehab-phase segmented control (`early / mid / late / any`) — visible only when an injury is selected; drives the recommendation query.
  - Filters row: search, body-area select, category select (reuses `BODY_AREAS` / `CATEGORIES`).
  - Grouped exercise cards by category with a "Select all in category" checkbox per group.
  - Each card: thumbnail (`videoThumbnail(video_url)` or first media entry), name, category/body-area badges, phase-tag badges when present, checkbox, and a compact **Day** number input (default `1`, min `1`) that stores the day on the selection.
  - When an injury is selected: a pinned "Recommended" group at the top, pre-selected, with an `advisory` badge and reason chips (including phase match); staff can uncheck or override.
  - Sticky footer: selected count, `Save selection as new Program` checkbox + program name input, player picker (same component as Tab A), start/end/notes, Assign button.
  - Duplicate-warning banner reuses the existing pattern.

Both tabs invalidate `qk.corrective.all` on success and share the players/injuries queries.

### 5. Non-goals / untouched

- No schema, RLS, or enum changes.
- No auto-selection or auto-assignment — recommendations and phase scoring are advisory.
- Program Builder, Exercise Library CRUD, Player queue, Team dashboard, RTP, Compliance Risk, audit triggers, notification templates — all unchanged.
- Program-level Recommendations Engine keeps working; the exercise-level scorer is added, not a replacement.

## Verification

- `bunx tsgo --noEmit` clean.
- Custom assignment with mixed day numbers → backing program rows land on the right week/day; progress seeds; notification fires.
- Custom assignment with an injury + phase selected → recommended list orders phase-matching exercises first with a visible reason chip.
- Program-based flow still works unchanged and hidden custom programs don't appear in the Programs list, but open normally from assignment detail.
