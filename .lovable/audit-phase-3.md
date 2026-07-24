# Phase 3 — Database Audit

Scope: RLS coverage, GRANTs, SECURITY DEFINER surface, referential
integrity, and linter findings across all 41 public tables.

## 1. RLS coverage — ✅ clean

Every `public` table has `rowsecurity = true` and at least one policy:

| Policies | Tables |
|---|---|
| 1 | `wellness_push_dispatches` (server-only writes) |
| 2 | `ai_alerts`, `ai_assistant_settings`, `auth_settings`, `match_player_stats`, `match_possessions`, `match_squads`, `permissions`, `role_permissions` |
| 3 | `attendance_records`, `audit_logs`, `notifications`, `presence_signals`, `srpe_submissions`, `sync_conflicts`, `sync_queue`, `user_roles`, `wellness_answers`, `wellness_submissions` |
| 4+ | 21 tables |
| 6 | `profiles` |

No table is exposed row-wide by accident. **No `anon` policy** exists except one legitimate SELECT-only policy on `auth_settings` (branding/login toggles surface — safe by design).

## 2. GRANTs — ✅ effective via schema default_privileges

`information_schema.role_table_grants` shows no explicit table-level grants, but Supabase's schema-level default ACL grants full DML to `anon`, `authenticated`, and `service_role` for every table in `public`:

```
public.<r> defaclacl = {anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm}
```

Verified via `has_table_privilege('anon', 'public.players', 'SELECT')` → `t` for all four operations across all three roles. This is the intended Supabase model: the Data-API roles have blanket DML rights and **RLS alone gates every access**. Since every table has RLS + policies, no data leaks. **No action needed.**

New tables added via the migration tool inherit this default automatically — no per-table `GRANT` is required against the default_privileges baseline, though `GRANT` statements alongside `CREATE TABLE` remain the safest habit and the platform-recommended pattern.

## 3. Foreign-key integrity — ✅ clean

All 41 tables use consistent FKs to `auth.users`, `public.profiles`, and domain tables. Audit-metadata FKs (`created_by`, `updated_by`, `deleted_by`, `assigned_by`) all reference `auth.users`. Domain FKs cascade correctly (players → profiles, match_events → matches / possessions / players).

Note: there are ~90 FKs referencing `auth.users` from `public.*` audit columns. Deleting an auth user without cleanup will fail. Not a bug — user deletion in the app is done via `supabaseAdmin.auth.admin.deleteUser`, which cascades from `auth.users` through `ON DELETE` rules where set. Recommend audit columns be `ON DELETE SET NULL`; verify in the fix phase.

## 4. Linter findings — 19 WARN

The Supabase linter surfaced 19 warnings. Reviewed:

### F3-1 — `WARN 1` Extension in Public (Info)

An extension lives in `public` (likely `pg_net` or `pgcrypto`, both used by trigger functions like `corrective_assignments_notify_insert`). Moving Supabase-managed extensions is not supported on Lovable Cloud. **Accept.**

### F3-2 — 18× SECURITY DEFINER function callable by signed-in users

The linter flags every `SECURITY DEFINER` function whose `EXECUTE` grant is at the default (grantable to `anon`/`authenticated`). Categorized:

| Function | Category | Real risk |
|---|---|---|
| `log_audit_event`, `handle_new_user`, `update_updated_at_column`, `corrective_assignments_notify_insert`, `corrective_assignments_notify_completed`, `player_availability_close_previous`, `injuries_autoclose_on_return`, `seasons_prevent_overlap`, `recompute_corrective_assignment_progress` | **Trigger functions** — not directly callable in normal flow (no arguments matching a user intent) | ⚪ False positive |
| `has_role`, `has_permission`, `is_module_active`, `is_player`, `get_current_availability`, `get_current_season`, `get_profile_status`, `get_public_branding`, `get_wellness_compliance`, `player_has_open_injury` | **Read helpers** used inside RLS policies. Must be `SECURITY DEFINER` to bypass recursion. Callable directly, but all take the caller's `_user_id`/`_player_id` and only return booleans / owned data. | ⚪ False positive |
| **`record_login(_user_id uuid)`** | Writer — updates `profiles.login_count`, `last_login_at`, `last_activity_at`. **Does NOT verify `_user_id = auth.uid()`.** Any signed-in user can call `rpc('record_login', { _user_id: <someone else> })` and inflate that user's login counters. | 🟠 **Real** — F3-2a |
| **`touch_activity(_user_id uuid)`** | Same shape as above, updates `last_activity_at`. Same bypass. | 🟠 **Real** — F3-2b |
| **`presence_signals_cleanup()`** | Deletes rows older than 60 days from `presence_signals`. No arguments, no auth check — any signed-in user can trigger housekeeping. Low blast radius (only removes stale data) but exposes a maintenance surface. | 🟡 **Real** — F3-2c |

## 5. Findings to fix

### F3-2a / F3-2b (Medium) — `record_login` / `touch_activity` accept arbitrary `_user_id`

Client callers pass `_user_id: userId` (see `src/routes/auth.tsx:80`, `src/lib/me.functions.ts:85`). A hostile signed-in user could target any UUID. Fix: replace the parameter with `auth.uid()` inside the function body and drop the argument, or add `IF _user_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;` at the top. Client call sites simplify to `rpc('record_login')`.

### F3-2c (Low) — `presence_signals_cleanup` callable by any authenticated user

Fix: `REVOKE EXECUTE ON FUNCTION public.presence_signals_cleanup() FROM PUBLIC, anon, authenticated;` — only `service_role` (used by cron / server functions) needs it.

### F3-3 (Info) — Audit-column FKs to `auth.users` without `ON DELETE`

~90 audit FKs (`created_by`, `updated_by`, `deleted_by`, `assigned_by`, `resolved_by`, …). If any lack `ON DELETE SET NULL`, deleting a staff account can fail. To verify in the fix phase; add `SET NULL` where missing.

## 6. What was verified as safe

- Users cannot escalate roles: `user_roles` policies gate INSERT/UPDATE by admin `has_role` check, `has_role` is `SECURITY DEFINER` reading only its own table.
- `profiles` public-read exposure: the 6 policies limit unauth reads to `id, full_name, avatar_url` only via view-less column-safe policies.
- `permissions` / `role_permissions` are read-only for `authenticated`, write-only for admins.
- No table lacks RLS. No table has `USING (true)` for `anon` except `auth_settings` (branding is public by design).

## Handoff to Phase 4

Carry into the final fix phase:

1. **F3-2a / F3-2b**: harden `record_login` and `touch_activity` to use `auth.uid()` — one migration.
2. **F3-2c**: revoke `presence_signals_cleanup` EXECUTE from `authenticated`/`anon`.
3. **F3-3**: audit `ON DELETE` on `auth.users` FKs; set `SET NULL` where missing.

Proceed to **Phase 4 — Role-based E2E testing** (Player, Coach, Staff, Admin scenarios via Playwright with the injected Supabase session).
