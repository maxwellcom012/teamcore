# Plan: Manageable Role Permissions per Module

## Goal
Turn the Roles page into a friendly per-module permissions manager. For every role (except **Admin**, which stays locked with full access), you can:
- Toggle a whole module on/off for that role.
- When on, pick an access level: **View only** or **View & Manage** (plus module-specific extras like Export / Submit / Complete when they exist).

## Current state
- 6 system roles exist: `admin`, `staff`, `coach`, `medical`, `analyst`, `player`.
- 35 permissions grouped across 12 modules (attendance, corrective, injuries, notifications, players, seasons, srpe, sync, training_load, wellness, admin, audit).
- Existing UI: flat checkbox grid, ALL system roles are locked (`is_system = true` blocks edits server-side).
- End goal: user assigns a role to a user and that role's module permissions apply.

## Changes

### 1. Backend (single migration)
- Unlock system roles for editing **except `admin`**:
  - Update `roles.functions.ts` guards: replace `if (role?.is_system) throw` with `if (role?.key === 'admin') throw new Error('Admin role cannot be modified')` for `toggleRolePermission`, `updateRole`, `deleteRole` (deletion still blocked for all system roles).
- Ensure the `admin` role always has every permission (idempotent seed inside the migration): `INSERT INTO role_permissions SELECT admin_id, id FROM permissions ON CONFLICT DO NOTHING`.
- No schema changes needed — existing `permissions.module` and `permissions.key` (`*.view`, `*.manage`, `*.export`, `*.submit`, `*.complete`) already model the levels.

### 2. UI redesign — `src/routes/_authenticated/roles.tsx`
Replace the flat checkbox grid with a **module list**:

```text
Coach                                            [Edit] [Delete]
──────────────────────────────────────────────────────────────
▸ Attendance                    [ On ⬤ ]   Access: ( ) View  (●) Manage   ☐ Export
▸ Corrective Programs           [ Off ○ ]
▸ Injuries                      [ On ⬤ ]   Access: (●) View  ( ) Manage
▸ Wellness                      [ On ⬤ ]   Access: ( ) View  (●) Manage   ☐ Export ☐ Submit
...
```

Behavior per module row:
- **Master switch**: off = removes every permission of that module for the role. On = grants at least `<module>.view`.
- **Access radio**: `View only` (only `.view`) vs `View & Manage` (adds `.manage`, and `availability.manage` for the players module).
- **Extras** (checkboxes shown only when they exist for the module): `export`, `submit`, `complete`.
- Admin-only module ("admin" group with `users.*`, `roles.manage`, `settings.*`, `audit.view`) is shown but disabled unless the selected role is a staff-tier role — still editable, just clearly labelled "Administration".

For the **Admin** role: show a read-only banner "Administrator has full access to all modules and cannot be modified." and render the modules as always-on/disabled.

Small helper `deriveModuleState(perms, module)` computes `{ enabled, level, extras }` from the set of permission keys, and `computeDiff(oldState, newState)` returns lists of permission IDs to add/remove. Saving a change calls `toggleRolePermission` in a small batch (one call per changed permission — the existing endpoint already handles single toggles, no new server fn required).

### 3. Copy & polish
- Page description: "Configure what each role can see and do per module. The Administrator role always has full access."
- Empty module list item disabled with tooltip "This module has no permissions yet."
- Keep the create/edit/delete role dialogs; block delete + rename for all system roles as today.

## Out of scope
- No change to how roles are assigned to users (that already works from the Users page).
- No new permission keys; we only reshape the existing set into a friendlier editor.

## Files touched
- `supabase` migration: unlock non-admin system roles + backfill admin permissions.
- `src/lib/roles.functions.ts`: swap `is_system` guard for `key === 'admin'` guard on toggle/update (keep delete blocking `is_system`).
- `src/routes/_authenticated/roles.tsx`: full UI rewrite to module-based editor.
