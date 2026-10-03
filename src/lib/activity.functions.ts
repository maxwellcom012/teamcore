import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requirePermission } from "@/lib/require-permission";

const rangeSchema = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  role: z.string().max(30).optional(),
});

export interface ActivityEventRow {
  id: string;
  user_id: string;
  session_id: string | null;
  user_role: string | null;
  event_type: string;
  occurred_at: string;
  route: string | null;
  page_name: string | null;
  feature: string | null;
  entity_type: string | null;
  match_id: string | null;
  player_id: string | null;
  duration_ms: number | null;
  device_type: string | null;
}

export interface ActivitySessionRow {
  id: string;
  user_id: string;
  user_role: string | null;
  started_at: string;
  last_activity_at: string;
  ended_at: string | null;
  end_reason: string | null;
  active_seconds: number;
  device_type: string | null;
  browser: string | null;
  operating_system: string | null;
}

export interface ActivityUser {
  id: string;
  name: string;
  email: string | null;
  role: string | null;
  playerId: string | null;
}

export interface ActivityDataset {
  events: ActivityEventRow[];
  sessions: ActivitySessionRow[];
  users: ActivityUser[];
  matches: Record<string, string>;
  players: Record<string, string>;
  truncated: boolean;
}

const EVENT_COLS =
  "id,user_id,session_id,user_role,event_type,occurred_at,route,page_name,feature,entity_type,match_id,player_id,duration_ms,device_type";
const MAX_ROWS = 50_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function pageAll<T>(build: (from: number, to: number) => any): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

/** Raw activity in a range plus the names needed to read it. Admin only. */
export const getActivityDataset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => rangeSchema.parse(d))
  .handler(async ({ data, context }): Promise<ActivityDataset> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "activity.view");

    const ev = await pageAll<ActivityEventRow>((a, b) => {
      let q = supabase
        .from("activity_events")
        .select(EVENT_COLS)
        .gte("occurred_at", data.from)
        .lt("occurred_at", data.to)
        .order("occurred_at", { ascending: true })
        .range(a, b);
      if (data.role) q = q.eq("user_role", data.role);
      return q;
    });
    const se = await pageAll<ActivitySessionRow>((a, b) => {
      let q = supabase
        .from("activity_sessions")
        .select(
          "id,user_id,user_role,started_at,last_activity_at,ended_at,end_reason,active_seconds,device_type,browser,operating_system",
        )
        .gte("started_at", data.from)
        .lt("started_at", data.to)
        .order("started_at", { ascending: true })
        .range(a, b);
      if (data.role) q = q.eq("user_role", data.role);
      return q;
    });

    const userIds = [...new Set([...ev.rows.map((e) => e.user_id), ...se.rows.map((s) => s.user_id)])];
    const matchIds = [...new Set(ev.rows.map((e) => e.match_id).filter(Boolean))] as string[];
    const playerIds = [...new Set(ev.rows.map((e) => e.player_id).filter(Boolean))] as string[];

    const users: ActivityUser[] = [];
    if (userIds.length) {
      const [{ data: profs }, { data: roles }, { data: pl }] = await Promise.all([
        supabase.from("profiles").select("id,email,full_name,display_name").in("id", userIds),
        supabase.from("user_roles").select("user_id, roles(key)").in("user_id", userIds),
        supabase.from("players").select("id,profile_id").in("profile_id", userIds),
      ]);
      const roleBy = new Map<string, string>();
      for (const r of (roles ?? []) as unknown as { user_id: string; roles: { key: string } | null }[]) {
        if (r.roles?.key && !roleBy.has(r.user_id)) roleBy.set(r.user_id, r.roles.key);
      }
      const playerBy = new Map((pl ?? []).map((p) => [p.profile_id as string, p.id as string]));
      const profBy = new Map((profs ?? []).map((p) => [p.id, p]));
      for (const id of userIds) {
        const p = profBy.get(id);
        users.push({
          id,
          name: p?.display_name || p?.full_name || p?.email || "Removed user",
          email: p?.email ?? null,
          role: roleBy.get(id) ?? null,
          playerId: playerBy.get(id) ?? null,
        });
      }
    }

    const matches: Record<string, string> = {};
    if (matchIds.length) {
      const { data: m } = await supabase
        .from("matches")
        .select("id,opponent_name,kickoff_at")
        .in("id", matchIds.slice(0, 500));
      for (const r of m ?? []) {
        matches[r.id] = `vs ${r.opponent_name ?? "Opponent"}${r.kickoff_at ? ` (${r.kickoff_at.slice(0, 10)})` : ""}`;
      }
    }
    const players: Record<string, string> = {};
    if (playerIds.length) {
      const { data: p } = await supabase
        .from("players")
        .select("id,display_name,full_name")
        .in("id", playerIds.slice(0, 500));
      for (const r of p ?? []) players[r.id] = r.display_name || r.full_name || "Player";
    }

    return {
      events: ev.rows,
      sessions: se.rows,
      users,
      matches,
      players,
      truncated: ev.truncated || se.truncated,
    };
  });

/** Confirms the caller may export before the browser builds the CSV. */
export const authorizeActivityExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePermission(context.supabase, context.userId, "activity.export");
    return { ok: true };
  });

export const purgeActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ days: z.number().int().min(30).max(3650) }).parse(d))
  .handler(async ({ data, context }) => {
    await requirePermission(context.supabase, context.userId, "activity.manage");
    const { data: n, error } = await context.supabase.rpc("activity_purge", {
      _older_than_days: data.days,
    });
    if (error) throw new Error(error.message);
    return { deleted: (n as number) ?? 0 };
  });
