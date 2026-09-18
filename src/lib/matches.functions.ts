import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";
import { fetchAllRows } from "@/lib/supabase-paging";
import type { Database } from "@/integrations/supabase/types";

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
    // A deleted or unknown match is a normal outcome, not a crash: returning
    // null lets each page show its own "match not found" message instead of
    // throwing a runtime error that blanks the screen.
    return row ?? null;
  });

export const createMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      opponent_name: string;
      competition_type: string;
      competition_name?: string | null;
      competition_id?: string | null;
      round_label?: string | null;
      kickoff_at: string; // ISO
      venue_type: string; // home | away | neutral
      venue_name?: string | null;
      formation_own?: string | null;
      notes?: string | null;
      season_id: string;
      // Match length is derived from the attached video / tagging, never typed
      // in the creation form. Scores are trigger-owned (tagged goals).
      duration_minutes?: number;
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
        competition_id: data.competition_id ?? null,
        round_label: data.round_label ?? null,
        kickoff_at: data.kickoff_at,
        venue_type: data.venue_type as "home",
        venue_name: data.venue_name ?? null,
        formation_own: data.formation_own ?? null,
        notes: data.notes ?? null,
        season_id: data.season_id,
        duration_minutes: data.duration_minutes ?? 90,
        abandoned: false,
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
      competition_id?: string | null;
      round_label?: string | null;
      kickoff_at?: string;
      venue_type?: string;
      venue_name?: string | null;
      formation_own?: string | null;
      notes?: string | null;
      /** Written by the app from video length / tagging — not by a form field. */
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

/**
 * Per-period attacking direction of our team on the tagging canvas.
 * Presentation-only setting: it re-orients maps/analysis, never the events.
 */
export const setMatchAttackDirection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { id: string; attack_direction: Record<string, "left" | "right"> | null }) => {
      const clean: Record<string, "left" | "right"> = {};
      for (const [k, v] of Object.entries(input.attack_direction ?? {})) {
        if (v === "left" || v === "right") clean[k] = v;
      }
      // Halves always swap sides — two sibling periods can never share a direction.
      const siblings: Array<[string, string]> = [
        ["first_half", "second_half"],
        ["extra_time_first", "extra_time_second"],
      ];
      for (const [a, b] of siblings) {
        if (clean[a] && clean[b] && clean[a] === clean[b]) {
          throw new Error(
            "Attacking direction must swap between halves — both halves cannot attack the same way.",
          );
        }
      }
      return { id: String(input.id), attack_direction: Object.keys(clean).length ? clean : null };
    },
  )

  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
    ]);
    const { error } = await supabase
      .from("matches")
      .update({ attack_direction: data.attack_direction } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    const { error } = await supabase
      .from("matches")
      .update({ deleted_at: new Date().toISOString() } as never)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listDeletedMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { q?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<(MatchListItem & { deleted_at: string })[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    let q = supabase
      .from("matches")
      .select(
        "id,opponent_name,competition_type,competition_name,venue_type,venue_name,kickoff_at,status,score_own,score_opponent,formation_own,notes,season_id,deleted_at",
      )
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false });
    if (data.q) q = q.ilike("opponent_name", `%${data.q}%`);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as (MatchListItem & { deleted_at: string })[];
  });

export const restoreMatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "match_analysis.manage");
    const { error } = await supabase
      .from("matches")
      .update({ deleted_at: null } as never)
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
    // Paged read: one Data API response is capped at 1,000 rows, so a heavily
    // tagged match silently lost its last events (and every number built on
    // them) before this.
    const rows = await fetchAllRows<Database["public"]["Tables"]["match_events"]["Row"]>((from, to) =>
      supabase
        .from("match_events")
        .select("*")
        .eq("match_id", data.matchId)
        .is("deleted_at", null)
        .order("minute", { ascending: true })
        .order("second", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    );
    return rows;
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
      /** Shooting context: body part used, and how the ball came into play. */
      body_part?: string | null;
      set_piece?: string | null;
      possession_id?: string | null;
      tags?: string[];
      metadata?: Record<string, unknown>;
      client_event_id?: string | null;
      // Phase 3 — clock/video synchronization. All optional: tagging continues
      // normally when no video is loaded.
      clock_ms?: number | null;
      video_source_id?: string | null;
      video_start_ms?: number | null;
      video_end_ms?: number | null;
      video_duration_ms?: number | null;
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
        body_part: data.body_part ?? null,
        set_piece: data.set_piece ?? null,
        possession_id: data.possession_id ?? null,
        tags: data.tags ?? [],
        metadata: (data.metadata ?? {}) as never,
        client_event_id: data.client_event_id ?? null,
        clock_ms: data.clock_ms ?? null,
        video_source_id: data.video_source_id ?? null,
        video_start_ms: data.video_start_ms ?? null,
        video_end_ms: data.video_end_ms ?? null,
        video_duration_ms: data.video_duration_ms ?? null,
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

// ---------- Event revision history ----------
// Every create / edit / delete / restore of a tagged event is captured by a
// database trigger into match_event_revisions. Nothing here writes history by
// hand, and restoring never deletes history — a restore is itself recorded.

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

export type EventRevision = {
  id: string;
  event_id: string;
  revision: number;
  operation: "insert" | "update" | "soft_delete" | "restore";
  changed_fields: string[];
  changed_by: string | null;
  changed_at: string;
  snapshot: Record<string, JsonValue>;
  previous: Record<string, JsonValue> | null;
};

export const listEventRevisions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string; eventId?: string; limit?: number }) => input)
  .handler(async ({ data, context }): Promise<EventRevision[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.tag",
      "match_analysis.manage",
      "match_analysis.review",
    ]);
    let q = supabase
      .from("match_event_revisions")
      .select("id,event_id,revision,operation,changed_fields,changed_by,changed_at,snapshot,previous")
      .eq("match_id", data.matchId)
      .order("changed_at", { ascending: false })
      .limit(Math.min(data.limit ?? 200, 500));
    if (data.eventId) q = q.eq("event_id", data.eventId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as EventRevision[];
  });

// Columns that a restore is allowed to rewrite. Identity and audit columns are
// intentionally excluded so a restore can never re-point an event elsewhere.
const RESTORABLE_COLUMNS = [
  "event_type",
  "outcome",
  "side",
  "period",
  "minute",
  "second",
  "player_id",
  "related_player_id",
  "x_start",
  "y_start",
  "x_end",
  "y_end",
  "possession_id",
  "tags",
  "metadata",
  "clock_ms",
  "video_source_id",
  "video_start_ms",
  "video_end_ms",
  "video_duration_ms",
] as const;

export const restoreEventRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { revisionId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    const { data: rev, error: revErr } = await supabase
      .from("match_event_revisions")
      .select("event_id,snapshot")
      .eq("id", data.revisionId)
      .maybeSingle();
    if (revErr) throw new Error(revErr.message);
    if (!rev) throw new Error("Revision not found");
    const snapshot = (rev.snapshot ?? {}) as Record<string, unknown>;

    const patch: Record<string, unknown> = { deleted_at: null };
    for (const col of RESTORABLE_COLUMNS) {
      if (col in snapshot) patch[col] = snapshot[col];
    }
    const { error } = await supabase
      .from("match_events")
      .update(patch as never)
      .eq("id", rev.event_id);
    if (error) throw new Error(error.message);
    return { ok: true, eventId: rev.event_id as string };
  });

// Bring back events that were deleted (soft-deleted) during tagging. Restores
// the state each event had immediately before its deletion.
export const restoreDeletedEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string; eventIds?: string[] }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["match_analysis.tag", "match_analysis.manage"]);
    let q = supabase
      .from("match_events")
      .select("id")
      .eq("match_id", data.matchId)
      .not("deleted_at", "is", null);
    if (data.eventIds?.length) q = q.in("id", data.eventIds);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const ids = (rows ?? []).map((r) => r.id as string);
    if (!ids.length) return { ok: true, restored: 0 };
    const { error: upErr } = await supabase
      .from("match_events")
      .update({ deleted_at: null } as never)
      .in("id", ids);
    if (upErr) throw new Error(upErr.message);
    return { ok: true, restored: ids.length };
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

// ---------- Participation (Phase 14A.1) ----------
//
// Match Participation is the single source of truth for per-player match
// minutes. Minutes are stored (not inferred later) so downstream stats,
// per-90 calculations and profiles read directly from this table.
//
// One row per (match_id, player_id, deleted_at IS NULL). Substitutions are
// modelled as two rows: the outgoing player with minute_out set, the
// incoming player with minute_in set to the same minute.

export type MatchParticipationRow = {
  id: string;
  match_id: string;
  player_id: string;
  squad_player_id: string | null;
  position: string | null;
  is_starter: boolean;
  minute_in: number;
  minute_out: number | null;
  minutes_played: number;
  is_captain: boolean;
  notes: string | null;
};

export type MatchParticipationInput = {
  player_id: string;
  squad_player_id?: string | null;
  position?: string | null;
  is_starter: boolean;
  minute_in: number;
  minute_out: number | null;
  is_captain?: boolean;
  notes?: string | null;
};

// Deterministic minutes calculation. Kept pure so callers can preview the
// stored value before persisting.
export function computeMinutesPlayed(
  minuteIn: number,
  minuteOut: number | null,
  matchDuration: number,
): number {
  const inM = Math.max(0, Math.floor(minuteIn));
  const endM = Math.max(inM, Math.floor(minuteOut ?? matchDuration));
  return Math.max(0, endM - inM);
}

export const listMatchParticipation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }): Promise<MatchParticipationRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.view",
      "match_analysis.manage",
      "match_analysis.tag",
      "match_analysis.review",
      "match_analysis.lineup",
    ]);
    const { data: rows, error } = await supabase
      .from("match_participations")
      .select(
        "id,match_id,player_id,squad_player_id,position,is_starter,minute_in,minute_out,minutes_played,is_captain,notes",
      )
      .eq("match_id", data.matchId)
      .is("deleted_at", null)
      .order("is_starter", { ascending: false })
      .order("minute_in", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []) as MatchParticipationRow[];
  });

export const saveMatchParticipation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string; entries: MatchParticipationInput[] }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "match_analysis.manage",
      "match_analysis.lineup",
    ]);

    // Read the match duration so minutes_played is stored (never inferred later).
    const { data: match, error: mErr } = await supabase
      .from("matches")
      .select("duration_minutes,abandoned")
      .eq("id", data.matchId)
      .maybeSingle();
    if (mErr) throw new Error(mErr.message);
    const duration = (match as { duration_minutes?: number } | null)?.duration_minutes ?? 90;

    // Replace strategy: delete existing rows for this match, then insert.
    const { error: delErr } = await supabase
      .from("match_participations")
      .delete()
      .eq("match_id", data.matchId);
    if (delErr) throw new Error(delErr.message);

    if (data.entries.length) {
      const rows = data.entries.map((e) => {
        const minutes = computeMinutesPlayed(e.minute_in, e.minute_out, duration);
        return {
          match_id: data.matchId,
          player_id: e.player_id,
          squad_player_id: e.squad_player_id ?? null,
          position: e.position ?? null,
          is_starter: e.is_starter,
          minute_in: Math.max(0, Math.floor(e.minute_in)),
          minute_out: e.minute_out == null ? null : Math.max(0, Math.floor(e.minute_out)),
          minutes_played: minutes,
          is_captain: e.is_captain ?? false,
          notes: e.notes ?? null,
          created_by: userId,
        };
      });
      const { error } = await supabase.from("match_participations").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
