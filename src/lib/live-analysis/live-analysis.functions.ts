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
  LiveSequenceRow,
  LiveSequenceStepRow,
  LiveSessionStatus,
  LiveSetupChange,
  LiveSetupPosition,
  LiveTimingAction,
} from "@/lib/live-analysis/taxonomy";

const VIEW_KEYS = ["match_analysis.view", "match_analysis.tag", "match_analysis.manage"];
const TAG_KEYS = ["match_analysis.tag", "match_analysis.manage"];

const SESSION_COLUMNS =
  "id,title,session_date,opponent,competition,context,duration_minutes,playing_style,status,current_period,notes,created_at,updated_at";
const EVENT_COLUMNS =
  "id,session_id,phase,event_type,outcome,channel,period,clock_ms,minute,second,x,y,player_id,opponent_player_name,linked_event_id,note,client_event_id,created_at";
const SEQUENCE_COLUMNS =
  "id,session_id,phase,event_type,outcome,channel,period,clock_ms,minute,second,note,client_event_id,created_at";
const STEP_COLUMNS =
  "id,sequence_id,sequence_index,player_id,position_code,receiver_player_id,receiver_position_code,clock_ms,x,y,x_end,y_end,channel";

export type LiveSession = {
  id: string;
  title: string | null;
  session_date: string;
  opponent: string;
  competition: string | null;
  context: string | null;
  duration_minutes: number | null;
  playing_style: string | null;
  status: LiveSessionStatus;
  current_period: LivePeriod;
  notes: string | null;
  created_at: string;
  updated_at: string;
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

/* ------------------------------------------------------------------ sessions */

export const listLiveSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, VIEW_KEYS);
    const { data, error } = await supabase
      .from("live_analysis_sessions")
      .select(SESSION_COLUMNS)
      .is("deleted_at", null)
      .order("session_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as LiveSession[];
  });

export const createLiveSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      opponent: string;
      sessionDate: string;
      competition?: string | null;
      context?: string | null;
      durationMinutes?: number | null;
      playingStyle?: string | null;
      title?: string | null;
    }) => {
      if (!input.opponent?.trim()) throw new Error("Opponent is required");
      if (!input.sessionDate) throw new Error("Date is required");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const { data: row, error } = await supabase
      .from("live_analysis_sessions")
      .insert({
        opponent: data.opponent.trim(),
        session_date: data.sessionDate,
        competition: data.competition ?? null,
        context: data.context ?? null,
        duration_minutes: data.durationMinutes ?? null,
        playing_style: data.playingStyle ?? null,
        title: data.title ?? null,
        created_by: userId,
        updated_by: userId,
      })
      .select(SESSION_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return row as unknown as LiveSession;
  });

export const deleteLiveSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const { error } = await supabase
      .from("live_analysis_sessions")
      .update({ deleted_at: new Date().toISOString(), updated_by: userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Session + setup + timings + events + sequences (with steps) in one round trip. */
export const getLiveSession = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => {
    if (!input.sessionId) throw new Error("sessionId is required");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, VIEW_KEYS);
    const sessionR = await supabase
      .from("live_analysis_sessions")
      .select(SESSION_COLUMNS)
      .eq("id", data.sessionId)
      .is("deleted_at", null)
      .maybeSingle();
    if (sessionR.error) throw new Error(sessionR.error.message);
    if (!sessionR.data) throw new Error("Live analysis session not found");

    const [setupR, timingR, eventR, seqR] = await Promise.all([
      supabase
        .from("live_analysis_setup")
        .select("formation,tactical_approach,positions,changes")
        .eq("session_id", data.sessionId)
        .maybeSingle(),
      supabase
        .from("live_analysis_half_timings")
        .select("id,period,action,occurred_at,clock_ms")
        .eq("session_id", data.sessionId)
        .order("occurred_at", { ascending: true }),
      supabase
        .from("live_analysis_events")
        .select(EVENT_COLUMNS)
        .eq("session_id", data.sessionId)
        .is("deleted_at", null)
        .order("clock_ms", { ascending: true }),
      supabase
        .from("live_analysis_sequences")
        .select(`${SEQUENCE_COLUMNS},steps:live_analysis_sequence_steps(${STEP_COLUMNS})`)
        .eq("session_id", data.sessionId)
        .is("deleted_at", null)
        .order("clock_ms", { ascending: true }),
    ]);
    for (const r of [setupR, timingR, eventR, seqR]) {
      if (r.error) throw new Error(r.error.message);
    }
    const setupRow = setupR.data as {
      formation: string | null;
      tactical_approach: string | null;
      positions: unknown;
      changes: unknown;
    } | null;

    const sequences = ((seqR.data ?? []) as unknown as LiveSequenceRow[]).map((s) => ({
      ...s,
      steps: (s.steps ?? []).slice().sort((a, b) => a.sequence_index - b.sequence_index),
    }));

    return {
      session: sessionR.data as unknown as LiveSession,
      setup: setupRow
        ? ({
            formation: setupRow.formation,
            tactical_approach: setupRow.tactical_approach,
            positions: (setupRow.positions ?? []) as LiveSetupPosition[],
            changes: (setupRow.changes ?? []) as LiveSetupChange[],
          } satisfies LiveSetup)
        : null,
      timings: (timingR.data ?? []) as unknown as LiveTiming[],
      events: (eventR.data ?? []) as unknown as LiveEventRow[],
      sequences,
    };
  });

/* -------------------------------------------------------------------- setup */

export const saveLiveSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      sessionId: string;
      formation: string | null;
      tacticalApproach: string | null;
      playingStyle: string | null;
      positions: LiveSetupPosition[];
      changes?: LiveSetupChange[];
    }) => {
      if (!input.sessionId) throw new Error("sessionId is required");
      if (input.positions.length > 11) throw new Error("At most 11 positions");
      const assigned = input.positions.map((p) => p.player_id).filter(Boolean);
      if (new Set(assigned).size !== assigned.length) {
        throw new Error("A player cannot be assigned to two positions");
      }
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const setup = await supabase
      .from("live_analysis_setup")
      .upsert(
        {
          session_id: data.sessionId,
          formation: data.formation,
          tactical_approach: data.tacticalApproach,
          positions: data.positions as unknown as never,
          changes: (data.changes ?? []) as unknown as never,
          created_by: userId,
          updated_by: userId,
        },
        { onConflict: "session_id" },
      )
      .select("session_id")
      .maybeSingle();
    if (setup.error) throw new Error(setup.error.message);

    const session = await supabase
      .from("live_analysis_sessions")
      .update({ playing_style: data.playingStyle, updated_by: userId })
      .eq("id", data.sessionId)
      .select(SESSION_COLUMNS)
      .maybeSingle();
    if (session.error) throw new Error(session.error.message);
    return { ok: true, session: session.data as unknown as LiveSession | null };
  });

/* -------------------------------------------------------------------- clock */

export const saveLiveTiming = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      sessionId: string;
      period: LivePeriod;
      action: LiveTimingAction;
      clockMs: number;
      nextPeriod: LivePeriod;
    }) => {
      if (!input.sessionId) throw new Error("sessionId is required");
      if (input.clockMs < 0) throw new Error("clockMs must be >= 0");
      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);

    const existing = await supabase
      .from("live_analysis_half_timings")
      .select("period,action")
      .eq("session_id", data.sessionId);
    if (existing.error) throw new Error(existing.error.message);
    const rows = (existing.data ?? []) as unknown as {
      period: LivePeriod;
      action: LiveTimingAction;
    }[];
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
    if (data.action === "end" && has(data.period, "end")) {
      throw new Error("This period has already ended");
    }

    const ins = await supabase.from("live_analysis_half_timings").insert({
      session_id: data.sessionId,
      period: data.period,
      action: data.action,
      clock_ms: Math.round(data.clockMs),
      created_by: userId,
    });
    if (ins.error) throw new Error(ins.error.message);

    const status: LiveSessionStatus =
      data.nextPeriod === "half_time"
        ? "half_time"
        : data.nextPeriod === "full_time"
          ? "completed"
          : "live";
    const up = await supabase
      .from("live_analysis_sessions")
      .update({ current_period: data.nextPeriod, status, updated_by: userId })
      .eq("id", data.sessionId)
      .select(SESSION_COLUMNS)
      .maybeSingle();
    if (up.error) throw new Error(up.error.message);
    return { ok: true, session: up.data as unknown as LiveSession | null };
  });

/* ------------------------------------------------------------------- events */

export type LiveEventInput = {
  sessionId: string;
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
  linkedEventId?: string | null;
  note?: string | null;
};

function validateEvent(input: LiveEventInput) {
  if (!input.sessionId) throw new Error("sessionId is required");
  if (!input.clientEventId) throw new Error("clientEventId is required");
  if (input.x < 0 || input.x > 100 || input.y < 0 || input.y > 100) {
    throw new Error("Event location must be inside the pitch");
  }
  if (input.period !== "first_half" && input.period !== "second_half") {
    throw new Error("Events can only be tagged while a half is running");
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
      .from("live_analysis_events")
      .upsert(
        {
          session_id: data.sessionId,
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
          linked_event_id: data.linkedEventId ?? null,
          note: data.note ?? null,
          tagged_by: userId,
        },
        { onConflict: "session_id,client_event_id" },
      )
      .select(EVENT_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Live event was not persisted");
    return row as unknown as LiveEventRow;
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
    const { error } = await supabase
      .from("live_analysis_events")
      .update(patch as never)
      .eq("id", data.id);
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
      .from("live_analysis_events")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* ---------------------------------------------------------------- sequences */

export type LiveSequenceInput = {
  sessionId: string;
  clientEventId: string;
  eventType: LiveEventType;
  outcome: LiveOutcome;
  period: LivePeriod;
  clockMs: number;
  minute: number;
  second: number;
  channel: LiveChannel | null;
  note?: string | null;
  steps: {
    playerId: string | null;
    positionCode: string | null;
    receiverPlayerId?: string | null;
    receiverPositionCode?: string | null;
    clockMs: number;
    x: number;
    y: number;
    xEnd?: number | null;
    yEnd?: number | null;
    channel: LiveChannel | null;
  }[];
};

/**
 * Saves a build-up as ONE sequence with ordered steps. Idempotent on
 * (session_id, client_event_id) so retries can never duplicate it.
 */
export const saveLiveSequence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: LiveSequenceInput) => {
    if (!input.sessionId) throw new Error("sessionId is required");
    if (!input.clientEventId) throw new Error("clientEventId is required");
    if (input.steps.length < 1) throw new Error("A build-up needs at least one pass");
    if (input.period !== "first_half" && input.period !== "second_half") {
      throw new Error("Sequences can only be tagged while a half is running");
    }
    for (const s of input.steps) {
      const pts = [
        [s.x, s.y],
        ...(s.xEnd != null && s.yEnd != null ? [[s.xEnd, s.yEnd]] : []),
      ];
      for (const [x, y] of pts) {
        if (x! < 0 || x! > 100 || y! < 0 || y! > 100) {
          throw new Error("Step location must be inside the pitch");
        }
      }
    }
    return input;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);

    const seq = await supabase
      .from("live_analysis_sequences")
      .upsert(
        {
          session_id: data.sessionId,
          client_event_id: data.clientEventId,
          phase: "offensive",
          event_type: data.eventType,
          outcome: data.outcome,
          channel: data.channel,
          period: data.period,
          clock_ms: Math.round(data.clockMs),
          minute: data.minute,
          second: data.second,
          note: data.note ?? null,
          created_by: userId,
        },
        { onConflict: "session_id,client_event_id" },
      )
      .select("id")
      .maybeSingle();
    if (seq.error) throw new Error(seq.error.message);
    const sequenceId = (seq.data as { id: string } | null)?.id;
    if (!sequenceId) throw new Error("Sequence was not persisted");

    // Replace steps so re-saving an edited sequence is deterministic.
    const del = await supabase
      .from("live_analysis_sequence_steps")
      .delete()
      .eq("sequence_id", sequenceId);
    if (del.error) throw new Error(del.error.message);

    const ins = await supabase.from("live_analysis_sequence_steps").insert(
      data.steps.map((s, i) => ({
        sequence_id: sequenceId,
        sequence_index: i,
        player_id: s.playerId,
        position_code: s.positionCode,
        receiver_player_id: s.receiverPlayerId ?? null,
        receiver_position_code: s.receiverPositionCode ?? null,
        clock_ms: Math.round(s.clockMs),
        x: s.x,
        y: s.y,
        x_end: s.xEnd ?? null,
        y_end: s.yEnd ?? null,
        channel: s.channel,
      })) as never,
    );
    if (ins.error) throw new Error(ins.error.message);
    return { ok: true, id: sequenceId };
  });

export const deleteLiveSequence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, TAG_KEYS);
    const { error } = await supabase
      .from("live_analysis_sequences")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export type { LiveSequenceStepRow };
