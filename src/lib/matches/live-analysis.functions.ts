import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import type {
  LiveChannel,
  LiveEventRow,
  LiveEventType,
  LiveOutcome,
  LivePeriod,
  LivePhase,
  LiveSetupChange,
  LiveSetupPosition,
  LiveTimingAction,
} from "@/lib/matches/live-analysis.shared";

const VIEW_KEYS = [
  "match_analysis.view",
  "match_analysis.tag",
  "match_analysis.manage",
  "match_analysis.review",
];
const TAG_KEYS = ["match_analysis.tag", "match_analysis.manage"];

export type LiveSession = {
  id: string;
  match_id: string;
  status: "setup" | "live" | "half_time" | "completed";
  playing_style: string | null;
  current_period: LivePeriod;
  notes: string | null;
};

export type LiveSetup = {
  formation: string | null;
  tactical_approach: string | null;
  positions: LiveSetupPosition[];
  changes: LiveSetupChange[];
};

export type LiveTiming = {
  id: string;
  period: LivePeriod;
  action: LiveTimingAction;
  occurred_at: string;
  clock_ms: number;
};

/** Session + setup + timings + events for one match, in one round trip. */
export const getLiveAnalysis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { matchId: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, VIEW_KEYS);
    const [sessionR, setupR, timingR, eventR] = await Promise.all([
      supabase
        .from("match_live_analysis")
        .select("id,match_id,status,playing_style,current_period,notes")
        .eq("match_id", data.matchId)
        .maybeSingle(),
      supabase
        .from("match_live_setup")
        .select("formation,tactical_approach,positions,changes")
        .eq("match_id", data.matchId)
        .maybeSingle(),
      supabase
        .from("match_live_half_timings")
        .select("id,period,action,occurred_at,clock_ms")
        .eq("match_id", data.matchId)
        .order("occurred_at", { ascending: true }),
      supabase
        .from("match_live_events")
        .select(
          "id,match_id,phase,event_type,outcome,channel,period,clock_ms,minute,second,x,y,player_id,opponent_player_name,note,client_event_id,created_at",
        )
        .eq("match_id", data.matchId)
        .is("deleted_at", null)
        .order("clock_ms", { ascending: true }),
    ]);
    for (const r of [sessionR, setupR, timingR, eventR]) {
      if (r.error) throw new Error(r.error.message);
    }
    const setupRow = setupR.data as
      | {
          formation: string | null;
          tactical_approach: string | null;
          positions: unknown;
          changes: unknown;
        }
      | null;
    return {
      session: (sessionR.data ?? null) as LiveSession | null,
      setup: setupRow
        ? ({
            formation: setupRow.formation,
            tactical_approach: setupRow.tactical_approach,
            positions: (setupRow.positions ?? []) as LiveSetupPosition[],
            changes: (setupRow.changes ?? []) as LiveSetupChange[],
          } satisfies LiveSetup)
        : null,
      timings: (timingR.data ?? []) as LiveTiming[],
      events: ((eventR.data ?? []) as unknown[]).map((e) => e as LiveEventRow),
    };
  });

export const saveLiveSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      matchId: string;
      formation: string | null;
      tacticalApproach: string | null;
      playingStyle: string | null;
      positions: LiveSetupPosition[];
      changes?: LiveSetupChange[];
    }) => {
      if (!input.matchId) throw new Error("matchId is required");
      if (input.positions.length > 11) throw new Error("At most 11 positions");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const setup = await supabase
      .from("match_live_setup")
      .upsert(
        {
          match_id: data.matchId,
          formation: data.formation,
          tactical_approach: data.tacticalApproach,
          positions: data.positions,
          changes: data.changes ?? [],
          updated_by: userId,
          created_by: userId,
        },
        { onConflict: "match_id" },
      )
      .select("match_id")
      .maybeSingle();
    if (setup.error) throw new Error(setup.error.message);

    const session = await supabase
      .from("match_live_analysis")
      .upsert(
        {
          match_id: data.matchId,
          playing_style: data.playingStyle,
          updated_by: userId,
          created_by: userId,
        },
        { onConflict: "match_id" },
      )
      .select("id,match_id,status,playing_style,current_period,notes")
      .maybeSingle();
    if (session.error) throw new Error(session.error.message);
    return { ok: true, session: session.data as LiveSession | null };
  });

/** Records a clock transition and keeps the session period in sync. */
export const saveLiveTiming = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      matchId: string;
      period: LivePeriod;
      action: LiveTimingAction;
      clockMs: number;
      nextPeriod: LivePeriod;
    }) => {
      if (!input.matchId) throw new Error("matchId is required");
      if (input.clockMs < 0) throw new Error("clockMs must be >= 0");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);

    const existing = await supabase
      .from("match_live_half_timings")
      .select("period,action")
      .eq("match_id", data.matchId);
    if (existing.error) throw new Error(existing.error.message);
    const rows = (existing.data ?? []) as { period: LivePeriod; action: LiveTimingAction }[];
    const has = (p: LivePeriod, a: LiveTimingAction) =>
      rows.some((r) => r.period === p && r.action === a);

    if (data.action === "start" && data.period === "second_half" && !has("first_half", "end")) {
      throw new Error("Cannot start the second half before the first half has ended");
    }
    if (data.action === "start" && has(data.period, "start")) {
      throw new Error("This period has already been started");
    }
    if (data.action === "end" && !has(data.period, "start")) {
      throw new Error("Cannot end a period that has not started");
    }

    const ins = await supabase.from("match_live_half_timings").insert({
      match_id: data.matchId,
      period: data.period,
      action: data.action,
      clock_ms: Math.round(data.clockMs),
      created_by: userId,
    });
    if (ins.error) throw new Error(ins.error.message);

    const status =
      data.nextPeriod === "half_time"
        ? "half_time"
        : data.nextPeriod === "full_time"
          ? "completed"
          : "live";
    const up = await supabase
      .from("match_live_analysis")
      .upsert(
        {
          match_id: data.matchId,
          current_period: data.nextPeriod,
          status,
          updated_by: userId,
          created_by: userId,
        },
        { onConflict: "match_id" },
      )
      .select("id,match_id,status,playing_style,current_period,notes")
      .maybeSingle();
    if (up.error) throw new Error(up.error.message);
    return { ok: true, session: up.data as LiveSession | null };
  });

export type LiveEventInput = {
  matchId: string;
  clientEventId: string;
  phase: LivePhase;
  eventType: LiveEventType;
  outcome: LiveOutcome | null;
  channel: LiveChannel | null;
  period: LivePeriod;
  clockMs: number;
  minute: number;
  second: number;
  x: number;
  y: number;
  playerId: string | null;
  opponentPlayerName?: string | null;
  note?: string | null;
};

function validateEvent(input: LiveEventInput) {
  if (!input.matchId) throw new Error("matchId is required");
  if (!input.clientEventId) throw new Error("clientEventId is required");
  if (input.x < 0 || input.x > 100 || input.y < 0 || input.y > 100) {
    throw new Error("Event location must be inside the pitch");
  }
  if (input.clockMs < 0) throw new Error("clockMs must be >= 0");
  return input;
}

/** Idempotent create — replaying a buffered event never duplicates it. */
export const createLiveEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validateEvent)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const { data: row, error } = await supabase
      .from("match_live_events")
      .upsert(
        {
          match_id: data.matchId,
          client_event_id: data.clientEventId,
          phase: data.phase,
          event_type: data.eventType,
          outcome: data.outcome,
          channel: data.channel,
          period: data.period,
          clock_ms: Math.round(data.clockMs),
          minute: data.minute,
          second: data.second,
          x: data.x,
          y: data.y,
          player_id: data.playerId,
          opponent_player_name: data.opponentPlayerName ?? null,
          note: data.note ?? null,
          tagged_by: userId,
        },
        { onConflict: "match_id,client_event_id" },
      )
      .select(
        "id,match_id,phase,event_type,outcome,channel,period,clock_ms,minute,second,x,y,player_id,opponent_player_name,note,client_event_id,created_at",
      )
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row as LiveEventRow;
  });

export const updateLiveEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      outcome?: LiveOutcome | null;
      channel?: LiveChannel | null;
      playerId?: string | null;
      note?: string | null;
      x?: number;
      y?: number;
    }) => {
      if (!input.id) throw new Error("id is required");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const patch: Record<string, unknown> = {};
    if (data.outcome !== undefined) patch["outcome"] = data.outcome;
    if (data.channel !== undefined) patch["channel"] = data.channel;
    if (data.playerId !== undefined) patch["player_id"] = data.playerId;
    if (data.note !== undefined) patch["note"] = data.note;
    if (data.x !== undefined) patch["x"] = data.x;
    if (data.y !== undefined) patch["y"] = data.y;
    const { error } = await supabase.from("match_live_events").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteLiveEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const { error } = await supabase
      .from("match_live_events")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
