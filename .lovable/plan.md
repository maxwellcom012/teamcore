# Fix: players cannot edit their own RPE answer

## What is happening

Confirmed by inspecting the database rules and the actual data:

- Players are allowed to **create** their own RPE answer (rule: own row or staff).
- Players are **not** allowed to **change** an existing RPE answer — the only edit rule requires staff-level RPE management permission.

The Submit RPE screen saves with a "create or update" operation. The first answer creates the row fine; a second attempt on the same session becomes an update and the database rejects it with the row-level security message the player sees.

### Why only Pavelh Ndzila

The data shows Pavelh already has an answer for today's session (10/08/2026, RPE 8, saved 08:33 UTC), so his second attempt (changing it to 1, as in the screenshot) was an edit — which is blocked. Most other players answered once and never edited, so they never hit the rule. Any player who tries to correct an answer will get the same error.


So the app's own 24-hour edit window is real, but the database never allowed the player to use it.

## Fix

Add an edit rule on the RPE table so a player can update **only their own** answer, while staff keep their existing full-manage rule. Everything else stays as-is:

- The existing app-side checks stay the authority for *when* an edit is allowed (edit window hours, editing disabled, must be present/late, availability blocks). Those already run before the save.
- Players still cannot touch anyone else's answer, and cannot delete answers.
- No change to the score/load formula, submission windows, or any UI text.

## Technical notes

- New policy on `public.srpe_submissions` for `UPDATE` to `authenticated`, with USING and WITH CHECK both matching `EXISTS (select 1 from players p where p.id = srpe_submissions.player_id and p.profile_id = auth.uid())`, alongside the current `Update sRPE - managers only` policy (policies are OR-ed).
- No code changes needed; `submitSrpe` in `src/lib/srpe.functions.ts` already resolves the caller's own player id and enforces the edit window before the upsert.

## Note (separate, not part of this fix)

The French wording in the screenshot is the phone browser's auto-translate of the English UI, not app text. Tell me if you want to suppress browser translation.
