import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

// Status mapping used in the UI:
//   scheduled = draft (editable, pre-tagging)
//   live      = tagging in progress
//   completed = submitted / read-only review
// Approval workflow (separate "approved" state) will be added in a later phase
// via migration; today "completed" is the terminal state.

export type MatchListItem = {
  id: string;
  opponent_name: string;
  competition_type: string;
  competition_name: string | null;
  venue_type: string;
  venue_name: string | null;
  kickoff_at: string;
  status: string;
  score_own: number | null;
  score_opponent: number | null;
  formation_own: string | null;
  notes: string | null;
  season_id: string;
};

export const listMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { status?: string; q?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<MatchListItem[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
    ]);
    let q = supabase
      .from("matches")
      .select(
        "id,opponent_name,competition_type,competition_name,venue_type,venue_name,kickoff_at,status,score_own,score_opponent,formation_own,notes,season_id",
      )
      .is("deleted_at", null)
      .order("kickoff_at", { ascending: false });
    if (data.status && data.status !== "all") {
      q = q.eq("status", data.status as "scheduled");
    }
    if (data.q) q = q.ilike("opponent_name", `%${data.q}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as MatchListItem[];
  });

export const getMatch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
    ]);
    const { data: row, error } = await supabase
      .from("matches")
      .select("*")
      .eq("id", data.id)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Match not found");
    return row;
  });

export const createMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      opponent_name: string;
      competition_type: string;
      competition_name?: string | null;
      kickoff_at: string; // ISO
      venue_type: string; // home | away | neutral
      venue_name?: string | null;
      formation_own?: string | null;
      notes?: string | null;
      season_id: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    const { data: row, error } = await supabase
      .from("matches")
      .insert({
        opponent_name: data.opponent_name,
        competition_type: data.competition_type as "league",
        competition_name: data.competition_name ?? null,
        kickoff_at: data.kickoff_at,
        venue_type: data.venue_type as "home",
        venue_name: data.venue_name ?? null,
        formation_own: data.formation_own ?? null,
        notes: data.notes ?? null,
        season_id: data.season_id,
        status: "scheduled",
        created_by: userId,
      })
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { id: row!.id as string };
  });

export const updateMatchDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      opponent_name?: string;
      competition_type?: string;
      competition_name?: string | null;
      kickoff_at?: string;
      venue_type?: string;
      venue_name?: string | null;
      formation_own?: string | null;
      notes?: string | null;
      score_own?: number | null;
      score_opponent?: number | null;
      duration_minutes?: number;
      abandoned?: boolean;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    const { id, ...rest } = data;
    const { error } = await supabase
      .from("matches")
      .update(rest as never)
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMatchStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; status: "scheduled" | "live" | "completed" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    const { error } = await supabase
      .from("matches")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Squad ----------

export type SquadRow = {
  id: string;
  player_id: string;
  role: string;
  shirt_number: number | null;
  position_code: string | null;
  is_captain: boolean;
};

export const getMatchSquad = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }): Promise<SquadRow[]> => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("match_squads")
      .select("id,player_id,role,shirt_number,position_code,is_captain")
      .eq("match_id", data.matchId)
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    return (rows ?? []) as SquadRow[];
  });

export const saveMatchSquad = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      matchId: string;
      entries: Array<{
        player_id: string;
        role: "starter" | "substitute" | "unused_sub";
        shirt_number: number | null;
        position_code: string | null;
        is_captain: boolean;
      }>;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.lineup",
      "match_analysis.manage",
    ]);
    // Replace strategy: soft-delete existing, insert new set.
    const { error: delErr } = await supabase
      .from("match_squads")
      .delete()
      .eq("match_id", data.matchId);
    if (delErr) throw new Error(delErr.message);
    if (data.entries.length) {
      const rows = data.entries.map((e) => ({ ...e, match_id: data.matchId }));
      const { error } = await supabase.from("match_squads").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

// ---------- Events ----------

export const listEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("match_events")
      .select("*")
      .eq("match_id", data.matchId)
      .is("deleted_at", null)
      .order("minute", { ascending: true })
      .order("second", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      match_id: string;
      event_type: string;
      outcome: string;
      side: "own" | "opponent";
      period: string;
      minute: number;
      second: number;
      player_id?: string | null;
      related_player_id?: string | null;
      x_start?: number | null;
      y_start?: number | null;
      x_end?: number | null;
      y_end?: number | null;
      possession_id?: string | null;
      tags?: string[];
      metadata?: Record<string, unknown>;
      client_event_id?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { data: row, error } = await supabase
      .from("match_events")
      .insert({
        match_id: data.match_id,
        event_type: data.event_type as "pass",
        outcome: data.outcome as "successful",
        side: data.side,
        period: data.period as "first_half",
        minute: data.minute,
        second: data.second,
        player_id: data.player_id ?? null,
        related_player_id: data.related_player_id ?? null,
        x_start: data.x_start ?? null,
        y_start: data.y_start ?? null,
        x_end: data.x_end ?? null,
        y_end: data.y_end ?? null,
        possession_id: data.possession_id ?? null,
        tags: data.tags ?? [],
        metadata: (data.metadata ?? {}) as never,
        client_event_id: data.client_event_id ?? null,
        tagged_by: userId,
      })
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row!;
  });

export const updateEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; patch: Record<string, unknown> }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { error } = await supabase
      .from("match_events")
      .update(data.patch as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { error } = await supabase
      .from("match_events")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Possessions ----------

export const listPossessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("match_possessions")
      .select("*")
      .eq("match_id", data.matchId)
      .is("deleted_at", null)
      .order("start_minute", { ascending: true })
      .order("start_second", { ascending: true });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const startPossession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      match_id: string;
      team: "own" | "opponent" | "contested";
      period: string;
      start_minute: number;
      start_second: number;
      phase: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { data: row, error } = await supabase
      .from("match_possessions")
      .insert({
        match_id: data.match_id,
        team: data.team,
        period: data.period as "first_half",
        start_minute: data.start_minute,
        start_second: data.start_second,
        metadata: { phase: data.phase } as never,
      })
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row!;
  });

export const endPossession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; end_minute: number; end_second: number }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { error } = await supabase
      .from("match_possessions")
      .update({
        end_minute: data.end_minute,
        end_second: data.end_second,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updatePossession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; team?: "own" | "opponent" | "contested"; phase?: string }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const patch: Record<string, unknown> = {};
    if (data.team) patch.team = data.team;
    if (data.phase) {
      // merge phase into metadata jsonb
      const { data: cur } = await supabase
        .from("match_possessions")
        .select("metadata")
        .eq("id", data.id)
        .maybeSingle();
      const md = (cur?.metadata ?? {}) as Record<string, unknown>;
      patch.metadata = { ...md, phase: data.phase };
    }
    if (Object.keys(patch).length) {
      const { error } = await supabase
        .from("match_possessions")
        .update(patch as never)
        .eq("id", data.id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
