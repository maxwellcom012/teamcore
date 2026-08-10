# RPE: fix the edit error + make the open/close window unambiguous

## Part 1 — Why players get the security error

Checked the database rules and the data:

- Players may **create** their own RPE answer, but the only **edit** rule requires staff-level RPE management permission.
- The Submit RPE screen saves with a "create or update" action, so a second attempt on the same session becomes an edit and is rejected with the row-level security message.
- Why only Pavelh Ndzila: he already had an answer for today's session (10/08/2026, RPE 8, saved 11:33 local) and tried to change it to 1. Most players answered once, so they never hit the rule. Anyone correcting an answer would get the same error.

Fix: allow a player to update **only their own** RPE row. The app already enforces *when* editing is allowed (24 h edit window, editing disabled, must be present/late, availability), so those rules stay the authority. Players still cannot touch other players' answers or delete anything.

## Part 2 — Why the survey looked open at 8 a.m.

Verified timings for the real sessions (local time = UTC+3):

```text
Sun 09/08  training  17:07 -> 17:29  (82 min)   RPE open 17:29 -> next day 17:29  (24h cutoff)
Mon 10/08  training  07:39 -> 09:27  (108 min)  RPE open 09:27 -> 21:27
Reminders for today's session started 09:30, i.e. right after it ended.
```

So today's session was **not** open at 8 a.m. What was open at 8 a.m. was **yesterday's session card**, because the closing time is currently "24 hours after the session ends". The Submit RPE page lists the last 2 days, and both cards look alike, so it reads as "today's training is already open".

Fixes (presentation + settings, no change to the load formula):

- Each session card gets an explicit line: session date, start–end time, and "Open until HH:MM" (or "Opens at HH:MM"), all in the club's local time, so a card for yesterday can't be mistaken for today's.
- Group the queue under headings "Today" and "Earlier", with earlier cards visually de-emphasised.
- Recommended setting change: close the survey at the end of the session day instead of 24 h after the end, so a session never stays open into the next morning. Configurable on the Training Load settings page; the opening delay stays configurable as today (currently 0 minutes = opens the moment the coach ends the session).

## Technical notes

- New RLS policy on `public.srpe_submissions` for `UPDATE` to `authenticated`, USING and WITH CHECK = `EXISTS (select 1 from players p where p.id = srpe_submissions.player_id and p.profile_id = auth.uid())`, alongside the existing manager policy. No code change needed for Part 1; `submitSrpe` in `src/lib/srpe.functions.ts` already resolves the caller's own player and enforces the edit window before the upsert.
- Part 2: extend `SrpeSessionQueueItem` with `opens_at` / `closes_at` (already computed by `srpeWindowFor`) and render them in `training-load.submit.tsx`; add an `end_of_day` closing option to `srpe_window` used by both `srpeWindowFor` and the reminders hook.

## Note

The French wording in your screenshot is the phone browser's auto-translation of the English UI, not app text.
