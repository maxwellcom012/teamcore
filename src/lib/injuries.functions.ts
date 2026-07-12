import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

export type InjuryListItem = {
  id: string;
  player_id: string;
  player_name: string;
  injury_type: string;
  body_area: string | null;
  body_side: string;
  severity: string;
  status: string;
  injured_on: string;
  expected_return_date: string | null;
  actual_return_date: string | null;
};

export const listInjuries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      q?: string;
      status?: string;
      severity?: string;
      playerId?: string;
    }) => input ?? {},
  )
  .handler(async ({ data, context }): Promise<InjuryListItem[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["injuries.view", "injuries.manage"]);

    let q = supabase
      .from("injuries")
      .select(
        "id,player_id,injury_type,body_area,body_side,severity,status,injured_on,expected_return_date,actual_return_date,player:players!inner(id,full_name,first_name,last_name)",
      )
      .is("deleted_at", null)
      .order("injured_on", { ascending: false });

    if (data.status && data.status !== "all")
      q = q.eq("status", data.status as "active" | "recovering" | "resolved" | "chronic");
    if (data.severity && data.severity !== "all")
      q = q.eq("severity", data.severity as "minor" | "moderate" | "severe" | "season_ending");
    if (data.playerId) q = q.eq("player_id", data.playerId);
    if (data.q) {
      const like = `%${data.q}%`;
      q = q.or(`injury_type.ilike.${like},body_area.ilike.${like}`);
    }

    const { data: rows, error } = await q.limit(500);
    if (error) throw new Error(error.message);

    return (rows ?? []).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (r: any): InjuryListItem => ({
        id: r.id,
        player_id: r.player_id,
        player_name: r.player?.full_name ?? `${r.player?.first_name ?? ""} ${r.player?.last_name ?? ""}`.trim(),
        injury_type: r.injury_type,
        body_area: r.body_area,
        body_side: r.body_side,
        severity: r.severity,
        status: r.status,
        injured_on: r.injured_on,
        expected_return_date: r.expected_return_date,
        actual_return_date: r.actual_return_date,
      }),
    );
  });

export const listInjuriesForPlayer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["injuries.view", "injuries.manage"]);
    const { data: rows, error } = await supabase
      .from("injuries")
      .select(
        "id,injury_type,body_area,body_side,severity,status,injured_on,expected_return_date,actual_return_date",
      )
      .eq("player_id", data.playerId)
      .is("deleted_at", null)
      .order("injured_on", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getInjury = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["injuries.view", "injuries.manage"]);
    const { data: row, error } = await supabase
      .from("injuries")
      .select("*,player:players(id,full_name,first_name,last_name,jersey_number,photo_path)")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Injury not found");
    return row;
  });

type InjuryInput = {
  player_id: string;
  season_id: string | null;
  injury_type: string;
  body_area: string | null;
  body_side: "left" | "right" | "both" | "central" | "unspecified";
  mechanism: string | null;
  severity: "minor" | "moderate" | "severe" | "season_ending";
  status: "active" | "recovering" | "resolved" | "chronic";
  injured_on: string;
  expected_return_date: string | null;
  actual_return_date: string | null;
  notes: string | null;
};

export const createInjury = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: InjuryInput) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "injuries.manage");

    const { data: row, error } = await supabase
      .from("injuries")
      .insert({
        ...data,
        reported_by: userId,
        created_by: userId,
        updated_by: userId,
      })
      .select("id,status,injured_on")
      .single();
    if (error) throw new Error(error.message);

    // Integration: create an availability entry sourced from the injury,
    // unless the injury was created as already resolved.
    if (row.status === "active" || row.status === "recovering") {
      await supabase.from("player_availability").insert({
        player_id: data.player_id,
        state: "injured" as const,
        source: "injury" as const,
        related_injury_id: row.id,
        effective_from: new Date(row.injured_on as string).toISOString(),
        notes: data.notes ?? null,
        created_by: userId,
      });

      // Sync player status too
      await supabase
        .from("players")
        .update({ status: "injured" as const, updated_by: userId })
        .eq("id", data.player_id);
    }

    // Web-push to staff (best-effort).
    try {
      const { notifyPermission } = await import("@/lib/push-triggers.server");
      const { data: player } = await supabase
        .from("players")
        .select("full_name,first_name,last_name")
        .eq("id", data.player_id)
        .maybeSingle();
      const pl = player as { full_name?: string; first_name?: string; last_name?: string } | null;
      const name =
        pl?.full_name || [pl?.first_name, pl?.last_name].filter(Boolean).join(" ") || "A player";
      await notifyPermission("injuries.manage", {
        title: "New injury reported",
        body: `${name} — ${data.injury_type} (${data.severity})`,
        url: `/injuries/${row.id}`,
        tag: `injury-created-${row.id}`,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
      });
    } catch (err) {
      console.warn("[injuries] push notify failed", (err as Error).message);
    }

    return { id: row.id as string };
  });

export const updateInjury = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: InjuryInput & { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "injuries.manage");
    const { id, ...patch } = data;
    const { error } = await supabase
      .from("injuries")
      .update({ ...patch, updated_by: userId })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resolveInjury = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; actual_return_date: string; notes?: string | null }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "injuries.manage");

    // Trigger `injuries_autoclose_on_return` will flip status to 'resolved'.
    const { data: updated, error } = await supabase
      .from("injuries")
      .update({
        actual_return_date: data.actual_return_date,
        notes: data.notes ?? undefined,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select("id,player_id,status")
      .single();
    if (error) throw new Error(error.message);

    // Only mark the player available again if NO other open injury remains.
    // If another open injury exists, we must NOT insert an 'available' row —
    // doing so would cause the `player_availability_close_previous` trigger to
    // close the availability record tied to the remaining open injury.
    const { count: remainingOpen } = await supabase
      .from("injuries")
      .select("id", { count: "exact", head: true })
      .eq("player_id", updated.player_id)
      .neq("id", updated.id)
      .is("deleted_at", null)
      .in("status", ["active", "recovering"]);

    if ((remainingOpen ?? 0) === 0) {
      await supabase.from("player_availability").insert({
        player_id: updated.player_id,
        state: "available" as const,
        source: "system" as const,
        related_injury_id: updated.id,
        effective_from: new Date(data.actual_return_date).toISOString(),
        notes: "Return-to-play marked from injury resolution",
        created_by: userId,
      });

      await supabase
        .from("players")
        .update({ status: "active" as const, updated_by: userId })
        .eq("id", updated.player_id);
    }

    return { ok: true };
  });


export const archiveInjury = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "injuries.manage");

    // Fetch the injury first so we know the player and can clean up availability.
    const { data: existing, error: fetchErr } = await supabase
      .from("injuries")
      .select("id,player_id")
      .eq("id", data.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) return { ok: true };

    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from("injuries")
      .update({
        deleted_at: nowIso,
        deleted_by: userId,
        updated_by: userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    // Availability cleanup: close any open availability row tied to this injury.
    // Then, if no other open injury remains for the player, mark them available.
    const { count: remainingOpen } = await supabase
      .from("injuries")
      .select("id", { count: "exact", head: true })
      .eq("player_id", existing.player_id)
      .neq("id", existing.id)
      .is("deleted_at", null)
      .in("status", ["active", "recovering"]);

    if ((remainingOpen ?? 0) === 0) {
      // Insert a system 'available' row — the `player_availability_close_previous`
      // trigger will close the orphaned injury-linked availability.
      await supabase.from("player_availability").insert({
        player_id: existing.player_id,
        state: "available" as const,
        source: "system" as const,
        related_injury_id: existing.id,
        effective_from: nowIso,
        notes: "Auto: injury archived",
        created_by: userId,
      });
      await supabase
        .from("players")
        .update({ status: "active" as const, updated_by: userId })
        .eq("id", existing.player_id);
    } else {
      // Other open injuries remain — just close this injury's availability row
      // without opening a new one (opening one would close a still-needed row).
      await supabase
        .from("player_availability")
        .update({ effective_to: nowIso })
        .eq("related_injury_id", existing.id)
        .is("effective_to", null)
        .is("deleted_at", null);
    }

    return { ok: true };
  });

export const restoreInjury = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "injuries.manage");

    const { data: row, error } = await supabase
      .from("injuries")
      .update({
        deleted_at: null,
        deleted_by: null,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select("id,player_id,status,injured_on")
      .single();
    if (error) throw new Error(error.message);

    // If it's still an open injury, re-open an availability row so the player
    // reflects injured state again (trigger closes any current 'available' row).
    if (row.status === "active" || row.status === "recovering") {
      await supabase.from("player_availability").insert({
        player_id: row.player_id,
        state: "injured" as const,
        source: "injury" as const,
        related_injury_id: row.id,
        effective_from: new Date().toISOString(),
        notes: "Auto: injury restored",
        created_by: userId,
      });
      await supabase
        .from("players")
        .update({ status: "injured" as const, updated_by: userId })
        .eq("id", row.player_id);
    }

    return { ok: true };
  });
