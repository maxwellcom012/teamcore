import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import type { Database } from "@/integrations/supabase/types";

type Json = Database["public"]["Tables"]["sync_queue"]["Row"]["payload"];
type SyncQueueUpdate = Database["public"]["Tables"]["sync_queue"]["Update"];

/**
 * Offline sync administration.
 *
 * Reuses the existing `sync_queue` and `sync_conflicts` tables exactly as they
 * are defined in the schema. No new tables, no RLS/permission changes.
 *
 * Permissions (reserved, no new permissions added):
 * - Reads : notifications.view OR notifications.manage
 * - Writes: notifications.manage
 */
const READ_PERMS = ["notifications.view", "notifications.manage"];
const MANAGE_PERM = "notifications.manage";

export type SyncStatus = Database["public"]["Enums"]["sync_status"];
export type SyncAction = Database["public"]["Enums"]["sync_action"];
export type SyncConflictResolution =
  Database["public"]["Enums"]["sync_conflict_resolution"];

export type SyncQueueRow = {
  id: string;
  user_id: string;
  entity_type: string;
  entity_id: string | null;
  server_entity_id: string | null;
  action: SyncAction;
  status: SyncStatus;
  retry_count: number;
  last_error: string | null;
  client_op_id: string;
  device_id: string | null;
  client_id: string | null;
  app_version: string | null;
  payload: unknown;
  metadata: unknown;
  client_created_at: string;
  queued_at: string;
  last_attempt_at: string | null;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SyncConflictRow = {
  id: string;
  queue_id: string | null;
  user_id: string | null;
  entity_type: string;
  entity_id: string | null;
  incoming: unknown;
  current: unknown;
  reason: string | null;
  resolution: SyncConflictResolution;
  resolved_by: string | null;
  resolved_at: string | null;
  metadata: unknown;
  created_at: string;
  updated_at: string;
};

export type SyncQueueFilters = {
  search?: string;
  status?: SyncStatus;
  entityType?: string;
  userId?: string;
  limit?: number;
};

export type SyncConflictFilters = {
  search?: string;
  entityType?: string;
  status?: "open" | "resolved";
  limit?: number;
};

export type ConflictResolutionChoice = "keep_local" | "keep_remote" | "merge_manual";

// ---------------------------------------------------------------------------
// READS
// ---------------------------------------------------------------------------

export const listSyncQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SyncQueueFilters | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<SyncQueueRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    let q = supabase
      .from("sync_queue")
      .select(
        "id,user_id,entity_type,entity_id,server_entity_id,action,status,retry_count,last_error,client_op_id,device_id,client_id,app_version,payload,metadata,client_created_at,queued_at,last_attempt_at,synced_at,created_at,updated_at",
      )
      .order("queued_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));

    if (data.status) q = q.eq("status", data.status);
    if (data.entityType) q = q.eq("entity_type", data.entityType);
    if (data.userId) q = q.eq("user_id", data.userId);
    if (data.search && data.search.trim()) {
      const s = data.search.trim();
      q = q.or(
        `entity_type.ilike.%${s}%,client_op_id.ilike.%${s}%,last_error.ilike.%${s}%`,
      );
    }

    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as SyncQueueRow[];
  });

export const getSyncQueueItem = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SyncQueueRow | null> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);
    const { data: row, error } = await supabase
      .from("sync_queue")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (row ?? null) as SyncQueueRow | null;
  });

export const listSyncConflicts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SyncConflictFilters | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<SyncConflictRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    let q = supabase
      .from("sync_conflicts")
      .select(
        "id,queue_id,user_id,entity_type,entity_id,incoming,current,reason,resolution,resolved_by,resolved_at,metadata,created_at,updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));

    if (data.entityType) q = q.eq("entity_type", data.entityType);
    if (data.status === "open") q = q.eq("resolution", "unresolved");
    if (data.status === "resolved") q = q.neq("resolution", "unresolved");
    if (data.search && data.search.trim()) {
      const s = data.search.trim();
      q = q.or(`entity_type.ilike.%${s}%,reason.ilike.%${s}%`);
    }

    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as SyncConflictRow[];
  });

export const getSyncConflict = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      conflict: SyncConflictRow | null;
      queueItem: SyncQueueRow | null;
    }> => {
      const { supabase, userId } = context;
      await requireAnyPermission(supabase, userId, READ_PERMS);
      const { data: conflict, error } = await supabase
        .from("sync_conflicts")
        .select("*")
        .eq("id", data.id)
        .maybeSingle();
      if (error) throw new Error(error.message);

      let queueItem: SyncQueueRow | null = null;
      if (conflict?.queue_id) {
        const { data: q } = await supabase
          .from("sync_queue")
          .select("*")
          .eq("id", conflict.queue_id)
          .maybeSingle();
        queueItem = (q ?? null) as SyncQueueRow | null;
      }
      return {
        conflict: (conflict ?? null) as SyncConflictRow | null,
        queueItem,
      };
    },
  );

export const getSyncDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, READ_PERMS);

    const [queueRes, conflictRes, recentQueueRes, recentConflictRes] =
      await Promise.all([
        supabase.from("sync_queue").select("status", { count: "exact" }),
        supabase
          .from("sync_conflicts")
          .select("resolution", { count: "exact" }),
        supabase
          .from("sync_queue")
          .select(
            "id,entity_type,action,status,retry_count,last_error,queued_at,updated_at,user_id",
          )
          .order("queued_at", { ascending: false })
          .limit(10),
        supabase
          .from("sync_conflicts")
          .select(
            "id,entity_type,entity_id,reason,resolution,created_at,resolved_at",
          )
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

    if (queueRes.error) throw new Error(queueRes.error.message);
    if (conflictRes.error) throw new Error(conflictRes.error.message);
    if (recentQueueRes.error) throw new Error(recentQueueRes.error.message);
    if (recentConflictRes.error) throw new Error(recentConflictRes.error.message);

    const queueStats: Record<SyncStatus, number> = {
      pending: 0,
      syncing: 0,
      synced: 0,
      failed: 0,
      conflict: 0,
    };
    for (const row of (queueRes.data ?? []) as { status: SyncStatus }[]) {
      queueStats[row.status] = (queueStats[row.status] ?? 0) + 1;
    }

    const conflictStats: Record<SyncConflictResolution, number> = {
      unresolved: 0,
      server_wins: 0,
      client_wins: 0,
      manual: 0,
    };
    for (const row of (conflictRes.data ?? []) as {
      resolution: SyncConflictResolution;
    }[]) {
      conflictStats[row.resolution] = (conflictStats[row.resolution] ?? 0) + 1;
    }

    const totalQueue =
      queueStats.pending +
      queueStats.syncing +
      queueStats.synced +
      queueStats.failed +
      queueStats.conflict;
    const backlog = queueStats.pending + queueStats.syncing;
    const failureRate =
      totalQueue > 0
        ? Math.round(((queueStats.failed + queueStats.conflict) / totalQueue) * 1000) / 10
        : 0;
    const openConflicts = conflictStats.unresolved;

    let health: "healthy" | "warning" | "critical" = "healthy";
    if (openConflicts > 0 || queueStats.failed > 0) health = "warning";
    if (failureRate > 25 || openConflicts > 25) health = "critical";

    return {
      queueStats,
      conflictStats,
      totals: {
        totalQueue,
        backlog,
        openConflicts,
        failureRate,
      },
      health,
      recentQueue: recentQueueRes.data ?? [],
      recentConflicts: recentConflictRes.data ?? [],
    };
  });

// ---------------------------------------------------------------------------
// WRITES
// ---------------------------------------------------------------------------

export const retrySyncQueueItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);
    const { error } = await supabase
      .from("sync_queue")
      .update({
        status: "pending",
        last_error: null,
        last_attempt_at: null,
      })
      .eq("id", data.id)
      .in("status", ["failed", "conflict"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const retryFailedSyncItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ids?: string[] } | undefined) => input ?? {})
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);

    let q = supabase
      .from("sync_queue")
      .update({ status: "pending", last_error: null, last_attempt_at: null })
      .in("status", ["failed", "conflict"]);
    if (data.ids && data.ids.length > 0) q = q.in("id", data.ids);

    const { error, count } = await q.select("id", { count: "exact" });
    if (error) throw new Error(error.message);
    return { ok: true, retried: count ?? 0 };
  });

export const resolveSyncConflict = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      conflictId: string;
      resolution: ConflictResolutionChoice;
      notes?: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, MANAGE_PERM);

    const dbResolution: SyncConflictResolution =
      data.resolution === "keep_local"
        ? "client_wins"
        : data.resolution === "keep_remote"
          ? "server_wins"
          : "manual";

    // Load conflict to know queue linkage
    const { data: conflict, error: cErr } = await supabase
      .from("sync_conflicts")
      .select("id,queue_id,metadata")
      .eq("id", data.conflictId)
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!conflict) throw new Error("Conflict not found");

    const metadata = {
      ...((conflict.metadata as Record<string, unknown>) ?? {}),
      resolution_choice: data.resolution,
      resolved_by: userId,
      resolved_at: new Date().toISOString(),
      notes: data.notes ?? null,
    };

    const { error: uErr } = await supabase
      .from("sync_conflicts")
      .update({
        resolution: dbResolution,
        resolved_by: userId,
        resolved_at: new Date().toISOString(),
        reason: data.notes ?? undefined,
        metadata,
      })
      .eq("id", data.conflictId);
    if (uErr) throw new Error(uErr.message);

    // Update the linked queue item, if any:
    //  - keep_remote  -> mark synced (server value stands)
    //  - keep_local / merge_manual -> requeue as pending for replay
    if (conflict.queue_id) {
      const nextStatus: SyncStatus =
        dbResolution === "server_wins" ? "synced" : "pending";
      const patch: Record<string, unknown> = { status: nextStatus };
      if (nextStatus === "synced") patch.synced_at = new Date().toISOString();
      if (nextStatus === "pending") {
        patch.last_error = null;
        patch.last_attempt_at = null;
      }
      const { error: qErr } = await supabase
        .from("sync_queue")
        .update(patch)
        .eq("id", conflict.queue_id);
      if (qErr) throw new Error(qErr.message);
    }

    return { ok: true, resolution: dbResolution };
  });
