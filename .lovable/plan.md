# Notifications overhaul plan

Cross-device by design: all reminders go through **web-push (VAPID)**, the same path already working on your iPhone 16 Pro. Same code delivers to Android Chrome/Firefox/Samsung, desktop browsers, and iOS 16.4+ PWAs — no per-OS branching. Requires user to have installed the PWA (iOS) and granted notification permission (already handled by `enable-push-card`).

---

## 1. Wellness reminders — every 10 min until submitted or window closes

**Window source:** `site_settings.wellness_window` already stores daily `start_time`/`end_time`.

**New cron `/api/public/hooks/wellness-reminders`, runs `*/10 * * * *`:**
1. Read current club time + wellness window; exit if outside window.
2. List active players (with `profile_id`).
3. Skip any player who already has a `wellness_submissions` row for today.
4. Push to remaining players: `"{first_name}, complete today's wellness check"` → deep-link `/wellness/today`.
5. Auto-stops once submitted OR window closes (re-evaluated each tick). Resets next day automatically.

---

## 2. sRPE reminders — every 10 min after session ends, per player, until answered

**Current state:** existing cron sends one generic push per player per day, no per-session, no personalization.

**Rewrite `/api/public/hooks/srpe-reminders.ts` (keep endpoint):**
1. Every 10 min, load today's `attendance_sessions` where `session_start_time + duration_minutes <= now` (session finished).
2. For each finished session, list players with attendance `present`/`late` who have NO `srpe_submissions` row for that `attendance_session_id`.
3. Send personalized push: `"{first_name}, please rate today's {session_type}"` → deep-link `/training-load/submit?session={id}`.
4. Once player submits → next tick excludes them automatically.
5. New session tomorrow (any type from attendance) → cycle restarts.

Change cron from 30 min → `*/10 * * * *`.

---

## 3. Corrective program notifications

**a) On assignment created** (`corrective_assignments` INSERT with a `player_id`):
- Migration adds `AFTER INSERT` trigger using `pg_net.http_post` → new endpoint `/api/public/hooks/corrective-assigned`.
- Endpoint pushes to that player: `"{first_name}, coach assigned you a new corrective program: {program_name}"` → opens `/my-correctives/{assignment_id}`.

**b) Reminder loop until player completes:**
- New cron `/api/public/hooks/corrective-reminders`, runs every 10 min (see Q1 below).
- For each assignment where `status NOT IN ('completed','cancelled')` AND `deleted_at IS NULL`, send push to the player.
- Reminders stop the moment player taps **Complete** (status → `completed`, already handled by `recompute_corrective_assignment_progress`). Merely opening the program does NOT stop reminders — only completion does, matching your requirement.

**c) On completion** (status transitions to `completed`):
- Migration adds `AFTER UPDATE` trigger → new endpoint `/api/public/hooks/corrective-completed`.
- Fan-out via `notifyPermission("corrective.manage")` to all coaches/admins: `"{player_name} completed the {program_name} corrective program"` → opens `/corrective-programs/assignments/{id}` (has links to player + program from there).

---

## 4. General broadcast notifications — status answer

**Not currently wired to push.** `announcements` table + UI exist, but creating one only stores in-app; no fan-out.

**Fix:** inside `createAnnouncement` server-fn, after insert call `notifyUserIds()` with the target audience (respecting the announcement's existing `audience` field: players / staff / all). Payload uses announcement title/body, deep-links to `/announcements/{id}`.

Result: admins can send a real-time general push to everyone from the existing "New announcement" screen — no new UI.

---

## Technical layout

**New files:**
- `src/routes/api/public/hooks/wellness-reminders.ts`
- `src/routes/api/public/hooks/corrective-assigned.ts`
- `src/routes/api/public/hooks/corrective-reminders.ts`
- `src/routes/api/public/hooks/corrective-completed.ts`

**Changed files:**
- `src/routes/api/public/hooks/srpe-reminders.ts` — per-session, per-player, personalized
- `src/lib/push-triggers.server.ts` — add `getPlayerFirstNames(userIds)` helper for personalization
- `src/lib/announcements.functions.ts` — add push fan-out inside create

**Database:**
- Migration: 2 triggers on `corrective_assignments` (INSERT + status-change UPDATE) using `pg_net`
- pg_cron: schedule wellness (`*/10 * * * *`), sRPE (change 30-min → `*/10 * * * *`), corrective (see Q1)

All endpoints keep the `apikey` header auth already used by `srpe-reminders.ts`.

---

## Questions before I build

1. **Corrective reminder frequency** — every 10 min matches wellness/sRPE, but corrective programs are usually multi-day. Suggested default: **every 4 hours during 08:00–20:00**. Force 10 min instead?
2. **Quiet hours** — should wellness/sRPE reminders be suppressed outside e.g. 07:00–22:00 club time, even if the window is open? Suggested default: **yes**.
3. **Announcement audience** — respect the announcement's existing `audience` field, or always push to everyone? Suggested default: **respect audience field**.
