# Fix: sRPE reminder pushes never reach players

## What I found (verified)

- The cron job `srpe-reminders-every-10min` runs fine and the endpoint answers `200`.
- Its latest responses are `{"ok":true,"sessions":1,"reminders":0}` — it sees today's session but treats it as "out of window", so nobody is notified.
- Reason: the reminder endpoint measures the survey window from the moment the session was **created**, while the player-facing survey measures it from the moment the session **ended**.
  - Today's session: created 04:48 UTC, ended 09:23 UTC, window = 0 min delay + 7 h.
  - Reminder logic: 04:48 → 11:48 (already closed hours ago → 0 reminders).
  - Player page logic: 09:23 → 16:23 (still open now).
- Push delivery itself is healthy: the account `xml_55@hotmail.com` has 8 active device subscriptions, and other reminder types (corrective) are delivering successfully.
- Zero `srpe_reminder` records exist for that account, confirming nothing was ever sent (not a device/PWA problem).

## The fix

1. In the sRPE reminder endpoint, replace the created_at-based window check with the same rule the survey uses: window opens `delay_minutes` after `ended_at` and closes `cutoff_hours` later. Sessions with no `ended_at` yet (still running/paused) are skipped, since there is nothing to rate.
2. Keep the existing guards unchanged: session must have a recorded duration, player must be marked present/late, players who already submitted are excluded, and each player is pinged at most once per configured interval (10 min minimum).
3. Keep the quiet-hours guard so no pings go out overnight.
4. Also review the wellness/corrective reminder hooks for the same created_at-vs-ended_at drift, and look into one cron call that currently returns a server error (502) so all three reminder jobs are healthy.

## Verification

- Call the reminder endpoint manually and confirm the response reports reminders sent for today's session.
- Confirm a `srpe_reminder` row appears for the test account and that the push arrives on the device.
- Confirm a second immediate call reports `interval-not-elapsed` (no spam).

## Technical notes

- File: `src/routes/api/public/hooks/srpe-reminders.ts` — window computation only.
- Reuse the shared window helper already used by `src/lib/srpe.functions.ts` so the two paths can't drift again.
- No database schema or settings changes needed; `srpe_window` settings stay as configured (delay 0 min, open 7 h, reminders every 10 min).
