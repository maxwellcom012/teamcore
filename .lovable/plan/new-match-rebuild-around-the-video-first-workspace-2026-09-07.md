# New Match — rebuild around the video-first workspace

## What exists today (verified)

- The New match form asks for: opponent, competition text, competition type, date/time, venue, formation, **duration (minutes)**, **our score**, **opponent score**, match state, notes.
- Score is already recalculated automatically in the backend from tagged goals, own goals, successful penalties, shots tagged "Goal" and conceded goals. Anything typed in the form is overwritten as soon as tagging starts, so the two score fields are misleading.
- Competition is a free-text field plus a fixed type list. Nothing is reusable, nothing can be described, renamed or deleted, and two spellings of the same league produce two different competitions in statistics.
- Match length is used in only one real place: the default "minute out" for starters in the participation screen (and as a filter value in statistics). The workspace already stores each half's video with its real duration and a clock offset, so the true match length is knowable from the video and the tagged half timings.
- Substitutions already exist as tagged events, but participation minutes are still typed by hand in a separate screen.

## The change

### 1. Competitions become real records, managed in Seasons

A new Competitions area inside the Seasons page: create, edit, delete (soft), with name, type (league / cup / friendly / tournament / training match), short description, and the season it belongs to. Deleting a competition that already has matches is blocked — it can be archived instead, so historical matches keep their competition.

Existing matches keep their typed competition text; on first save a match can be attached to a competition record. Nothing already tagged is touched.

### 2. New match becomes a short, honest form

Fields kept: opponent name, competition (dropdown of the current season's competitions, with a link to add one), round/stage (optional free text, e.g. "Matchday 7", "Quarter-final"), match date, kickoff time, venue type, venue name, formation, notes.

Fields removed: our score, opponent score, duration (minutes).

Score is shown on the match page as "syncs from tagging" and stays read-only. Match length is derived: half video durations when videos are attached, otherwise the tagged half-end times, otherwise a season-level default (90) used silently.

### 3. Creation becomes a 3-step flow, ending in the workspace

```text
Step 1  Match info      opponent, competition, round, date/time, venue, formation, notes
Step 2  Match video     attach 1st half / 2nd half (file or link) — skippable
Step 3  Squad           starting XI + bench on the formation pitch
        →  Open Tagging Workspace
```

Every step saves immediately, so a match can be left after step 1 and finished later. The match page shows a small readiness strip: Info / Video / Squad / Tagged, each clickable.

### 4. Minutes played come from the workspace, not from typing

The participation screen becomes derived: starters, substitutions on/off and red cards tagged in the workspace produce each player's minutes automatically, against the derived match length. A coach can still override a single player's minutes manually, and an overridden row is marked as such so it is obvious what is measured and what is hand-entered.

## My recommendation beyond the request

- **Season default match length** (90 / 80 / 70 / 60) set once per competition instead of per match — youth cups differ from the league, and nobody wants to retype it 30 times.
- **Opponent list per season** built from previously entered opponents, offered as suggestions while still allowing a new name. This alone removes most duplicate-team noise in team statistics.
- **Keep "abandoned"** but move it to the match page, not the creation form — it is a result of what happened, not something known beforehand.
- **Do not** add an opponent squad/lineup step: our analysis is our team only, and there is no tagged opponent-player data to justify it.

## Technical notes

- Migration: `competitions` table (id, season_id, name, slug, type, description, default_duration_minutes, archived_at, soft-delete + audit columns) with GRANTs and RLS mirroring `seasons` (read for authenticated, manage behind `seasons.manage`); `matches` gains `competition_id` (nullable, FK) and `round_label`. `competition_name` / `competition_type` stay for historical rows and are backfilled on save.
- `matches.duration_minutes` stays in the schema (statistics read it) but is written by the app from video durations / half timings instead of the form; `score_own` / `score_opponent` remain trigger-owned.
- Server functions: `listCompetitions` / `createCompetition` / `updateCompetition` / `archiveCompetition` in a new `src/lib/competitions.functions.ts` following the `seasons.functions.ts` permission pattern; `createMatch` / `updateMatchDraft` accept `competition_id` and `round_label` and drop score/duration inputs.
- Frontend: split `match-form.tsx` into the step-1 info form plus a stepper route for New match; participation editor gains a derived-minutes source with per-row manual override; statistics keep reading the same columns, so no metric methodology changes.
- No stored event, taxonomy, coordinate or score recalculation is altered.
