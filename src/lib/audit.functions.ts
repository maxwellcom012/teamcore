import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";
import type { Database } from "@/integrations/supabase/types";

type Json = Database["public"]["Tables"]["audit_logs"]["Row"]["before_data"];

export type AuditAction = "create" | "update" | "delete" | "restore";

export type AuditLogRow = {
  id: string;
  entity_type: string;
  entity_id: string | null;
  action: AuditAction;
  actor_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  created_at: string;
};

export type AuditLogDetail = AuditLogRow & {
  before_data: Json;
  after_data: Json;
  diff: Json;
  metadata: Json;
  ip_address: string | null;
  user_agent: string | null;
  request_id: string | null;
  device_id: string | null;
  client_id: string | null;
};

export type AuditFilters = {
  search?: string;
  entityType?: string;
  action?: AuditAction;
  actorId?: string;
  entityId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
};

export const listAuditLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AuditFilters) => input ?? {})
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "audit.view");

    const page = Math.max(1, data.page ?? 1);
    const pageSize = Math.min(100, Math.max(10, data.pageSize ?? 25));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let q = supabase
      .from("audit_logs")
      .select("id, entity_type, entity_id, action, actor_id, actor_email, created_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (data.entityType) q = q.eq("entity_type", data.entityType);
    if (data.action) q = q.eq("action", data.action);
    if (data.actorId) q = q.eq("actor_id", data.actorId);
    if (data.entityId) q = q.eq("entity_id", data.entityId);
    if (data.fromDate) q = q.gte("created_at", data.fromDate);
    if (data.toDate) q = q.lte("created_at", data.toDate);
    if (data.search) {
      const s = data.search.trim();
      if (s) q = q.or(`entity_type.ilike.%${s}%,actor_email.ilike.%${s}%`);
    }

    const { data: rows, error, count } = await q;
    if (error) throw new Error(error.message);

    const actorIds = Array.from(
      new Set((rows ?? []).map((r) => r.actor_id).filter((v): v is string => !!v)),
    );
    const profileMap = new Map<
      string,
      { full_name: string | null; display_name: string | null; email: string | null }
    >();
    if (actorIds.length > 0) {
      const { data: profiles, error: pErr } = await supabase
        .from("profiles")
        .select("id, full_name, display_name, email")
        .in("id", actorIds);
      if (pErr) throw new Error(pErr.message);
      (profiles ?? []).forEach((p) =>
        profileMap.set(p.id as string, {
          full_name: (p.full_name as string | null) ?? null,
          display_name: (p.display_name as string | null) ?? null,
          email: (p.email as string | null) ?? null,
        }),
      );
    }

    const items: AuditLogRow[] = (rows ?? []).map((r) => {
      const p = r.actor_id ? (profileMap.get(r.actor_id as string) ?? null) : null;
      return {
        id: r.id as string,
        entity_type: r.entity_type as string,
        entity_id: (r.entity_id as string | null) ?? null,
        action: r.action as AuditAction,
        actor_id: (r.actor_id as string | null) ?? null,
        actor_email: (r.actor_email as string | null) ?? p?.email ?? null,
        actor_name: p?.display_name ?? p?.full_name ?? null,
        created_at: r.created_at as string,
      };
    });

    return {
      items,
      total: count ?? items.length,
      page,
      pageSize,
    };
  });

export const getAuditLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<AuditLogDetail> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "audit.view");
    const { data: row, error } = await supabase
      .from("audit_logs")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Audit log not found");
    let p: { full_name: string | null; display_name: string | null; email: string | null } | null =
      null;
    if (row.actor_id) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name, display_name, email")
        .eq("id", row.actor_id)
        .maybeSingle();
      if (prof) {
        p = {
          full_name: (prof.full_name as string | null) ?? null,
          display_name: (prof.display_name as string | null) ?? null,
          email: (prof.email as string | null) ?? null,
        };
      }
    }

    return {
      id: row.id,
      entity_type: row.entity_type,
      entity_id: row.entity_id ?? null,
      action: row.action,
      actor_id: row.actor_id ?? null,
      actor_email: row.actor_email ?? p?.email ?? null,
      actor_name: p?.display_name ?? p?.full_name ?? null,
      created_at: row.created_at,
      before_data: row.before_data,
      after_data: row.after_data,
      diff: row.diff,
      metadata: row.metadata,
      ip_address: (row.ip_address as string | null) ?? null,
      user_agent: row.user_agent ?? null,
      request_id: row.request_id ?? null,
      device_id: row.device_id ?? null,
      client_id: row.client_id ?? null,
    };
  });

export const listAuditEntityTypes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<string[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "audit.view");
    const { data, error } = await supabase
      .from("audit_logs")
      .select("entity_type")
      .order("entity_type")
      .limit(1000);
    if (error) throw new Error(error.message);
    const set = new Set<string>();
    (data ?? []).forEach((r) => set.add(r.entity_type as string));
    return Array.from(set).sort();
  });
