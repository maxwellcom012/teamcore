# Sync Infrastructure Audit

Read-only audit of `sync_queue` and `sync_conflicts`. No code changes.

## 1. Schema

### `sync_queue` (21 cols)
Identity: `id`, `user_id` (FK `auth.users`, CASCADE), `client_op_id` (text), unique `(user_id, client_op_id)` → idempotency key.
Entity target: `entity_type` (text, NOT NULL), `entity_id` (uuid, nullable — for creates before server ID), `server_entity_id` (uuid, nullable — set after server insert), `action` (`sync_action` enum: create | update | delete).
Payload: `payload` jsonb NOT NULL default `{}`, `metadata` jsonb NOT NULL default `{}`.
Lifecycle: `status` (`sync_status` enum: pending | syncing | synced | failed | conflict, default pending), `retry_count` int default 0, `last_error` text, `client_created_at`, `queued_at`, `last_attempt_at`, `synced_at`.
Client context: `device_id`, `client_id`, `app_version` (all text).
Timestamps: `created_at`, `updated_at`.

### `sync_conflicts` (14 cols)
Link: `queue_id` FK → `sync_queue(id)` ON DELETE SET NULL (conflict survives queue prune).
Ownership: `user_id` FK `auth.users` (SET NULL), `entity_type`, `entity_id`.
Payloads: `incoming` jsonb, `current` jsonb (both NOT NULL, default `{}`).
Resolution: `resolution` (`sync_conflict_resolution` enum: server_wins | client_wins | manual | unresolved, default `server_wins` — noted: real default should probably be `unresolved`), `resolved_by` FK `auth.users`, `resolved_at`, `reason` text, `metadata` jsonb.
Timestamps: `created_at`, `updated_at`.

### Enums present
`sync_action` (create/update/delete), `sync_status` (pending/syncing/synced/failed/conflict), `sync_conflict_resolution` (server_wins/client_wins/manual/unresolved).

## 2. Indexes
`sync_queue`: PK, unique `(user_id, client_op_id)`, `(user_id, status)`, `(status)`, `(entity_type, entity_id)`, partial `(queued_at) WHERE status='pending'`, partial `(device_id) WHERE device_id IS NOT NULL`.
`sync_conflicts`: PK, `(queue_id)`, `(entity_type, entity_id)`, `(user_id)`, `(resolution)`.
Coverage is solid for dispatcher scans and per-user views.

## 3. RLS Policies
Both tables have RLS enabled with per-op policies scoped to `authenticated` role.

`sync_queue`:
- INSERT — self only (`user_id = auth.uid()`).
- SELECT — self OR `has_permission('sync.view')`.
- UPDATE — self OR `has_permission('sync.manage')`.
- No DELETE policy → clients cannot delete; only service_role can prune.

`sync_conflicts`:
- INSERT — self OR `has_permission('sync.manage')` (allows server-side conflict recording under user context).
- SELECT — self OR `has_permission('sync.view')`.
- UPDATE — `has_permission('sync.manage')` only (users cannot self-resolve).
- No DELETE policy.

Permissions `sync.view` / `sync.manage` are referenced but must be verified in the `permissions` catalog before the admin UI is built.

## 4. Triggers
Only `update_updated_at_column` BEFORE UPDATE on each table.
Missing: audit trigger (`log_audit_event`) is NOT attached to either table, unlike most domain tables. Sync ops therefore leave no audit trail today.

## 5. Constraints / FKs
`sync_queue.user_id` → `auth.users` CASCADE (queue purged on user delete).
`sync_conflicts.queue_id` → `sync_queue` SET NULL, `user_id` SET NULL, `resolved_by` no action.
No CHECK constraints on retry_count, status transitions, or payload shape.

## 6. Current Usage
Codebase-wide search: **zero references** outside `src/integrations/supabase/types.ts` (generated). No server functions, no hooks, no UI, no dispatcher, no client enqueuer, no query keys. Row counts: both tables empty.

The infrastructure is provisioned but entirely unused — a greenfield surface ready for the Offline Sync phase.

## 7. Gaps to Address in the Offline Sync Phase

1. **Permission catalog check** — confirm `sync.view` and `sync.manage` exist in `permissions` and are assigned to admin/staff roles; add if missing (permission-catalog migration, not schema).
2. **Missing DELETE policies** — decide whether users may cancel their own pending queue rows; if yes, add a scoped DELETE policy (`user_id = auth.uid() AND status = 'pending'`). Otherwise leave prune to service_role.
3. **Conflict default** — `sync_conflicts.resolution` defaults to `server_wins`; conflicts should be recorded as `unresolved` until reviewed. Consider a migration to change default.
4. **Audit coverage** — attach existing `log_audit_event` trigger to both tables so resolutions and manual overrides land in `audit_logs`.
5. **Status transition guard** — no trigger prevents illegal transitions (e.g. synced → pending). Optional lightweight validation trigger.
6. **Retention** — no TTL for `synced` rows; plan a scheduled prune (e.g. `synced_at < now() - interval '30 days'`) once dispatcher exists.
7. **Realtime** — decide whether to enable `supabase_realtime` publication on `sync_queue` so devices see status flips without polling.

## 8. Recommended Implementation Order (next phase, not now)

```text
1. Permission catalog: ensure sync.view / sync.manage exist and are granted.
2. Small schema polish migration:
   - default resolution -> 'unresolved'
   - attach log_audit_event trigger on both tables
   - optional DELETE policy for own pending queue rows
3. shared/enums module: mirror sync_action / sync_status / sync_conflict_resolution.
4. Server functions (src/lib/sync.functions.ts):
   - enqueueOperation, listMyQueue, retryOperation, cancelOperation
   - listConflicts, getConflict, resolveConflict (manager)
   - dispatchSyncQueue (permission-gated, mirrors notifications dispatcher shape)
5. Client enqueuer + device_id/app_version capture (client-side utility).
6. Admin UI under /sync: queue table, conflict inbox, resolution modal.
7. Player-facing "My sync status" surface (optional, later).
```

## 9. Non-goals for this audit
No code, no migrations, no permission changes executed. Deliverable is this plan only.
