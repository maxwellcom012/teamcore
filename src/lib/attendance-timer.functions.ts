import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission, requirePermission } from "@/lib/require-permission";

export type SessionLiveState = "not_started" | "running" | "paused" | "ended";

export type SessionTimer = {
  id: string;
  title: string;
  session_type: "training" | "match";
  session_date: string;
  live_state: SessionLiveState;
  started_at: string | null;
  ended_at: string | null;
  accumulated_seconds: number;
  last_resumed_at: string | null;
  duration_minutes: number | null;
  /** Server-computed elapsed seconds at the moment of the response. */
  elapsed_seconds: number;
  /** Server clock, so the client can drift-correct its local ticker. */
  server_now: string;
  /** True when at least one attendance record exists for the session. */
  attendance_recorded?: boolean;
};

const TIMER_COLUMNS =
  "id,title,session_type,session_date,live_state,started_at,ended_at,accumulated_seconds,last_resumed_at,duration_minutes";

type TimerRow = {
  id: string;
  title: string;
  session_type: "training" | "match";
  session_date: string;
  live_state: SessionLiveState;
  started_at: string | null;
  ended_at: string | null;
  accumulated_seconds: number | null;
  last_resumed_at: string | null;
  duration_minutes: number | null;
};

function elapsedOf(row: TimerRow, nowMs: number): number {
  const base = row.accumulated_seconds ?? 0;
  if (row.live_state !== "running" || !row.last_resumed_at) return base;
  const running = Math.max(0, Math.floor((nowMs - new Date(row.last_resumed_at).getTime()) / 1000));
  return base + running;
}

function toTimer(row: TimerRow, nowMs: number): SessionTimer {
  return {
    id: row.id,
    title: row.title,
    session_type: row.session_type,
    session_date: row.session_date,
    live_state: row.live_state,
    started_at: row.started_at,
    ended_at: row.ended_at,
    accumulated_seconds: row.accumulated_seconds ?? 0,
    last_resumed_at: row.last_resumed_at,
    duration_minutes: row.duration_minutes,
    elapsed_seconds: elapsedOf(row, nowMs),
    server_now: new Date(nowMs).toISOString(),
  };
}

/** The session currently running or paused (at most one), for the app-wide dock. */
export const getActiveSessionTimer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SessionTimer | null> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);
    const { data, error } = await supabase
      .from("attendance_sessions")
      .select(TIMER_COLUMNS)
      .is("deleted_at", null)
      .in("live_state", ["running", "paused"])
      .order("started_at", { ascending: false })
      .limit(1);
    if (error) throw new Error(error.message);
    const row = (data ?? [])[0] as TimerRow | undefined;
    return row ? toTimer(row, Date.now()) : null;
  });

/** Sessions from today that have not been timed yet — candidates for "Start now". */
export const listStartableSessions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SessionTimer[]> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from("attendance_sessions")
      .select(TIMER_COLUMNS)
      .is("deleted_at", null)
      .eq("live_state", "not_started")
      .lte("session_date", today)
      .order("session_date", { ascending: false })
      .limit(5);
    if (error) throw new Error(error.message);
    const now = Date.now();
    const rows = (data ?? []) as TimerRow[];
    if (rows.length === 0) return [];

    // Attendance must be recorded before a session can be started, so the dock
    // needs to know which candidates already have marks.
    const { data: recs, error: recErr } = await supabase
      .from("attendance_records")
      .select("session_id")
      .in(
        "session_id",
        rows.map((r) => r.id),
      );
    if (recErr) throw new Error(recErr.message);
    const marked = new Set(((recs ?? []) as Array<{ session_id: string }>).map((r) => r.session_id));

    return rows.map((r) => ({ ...toTimer(r, now), attendance_recorded: marked.has(r.id) }));
  });

export const getSessionTimer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SessionTimer | null> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);
    const { data: row, error } = await supabase
      .from("attendance_sessions")
      .select(TIMER_COLUMNS)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row ? toTimer(row as TimerRow, Date.now()) : null;
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadRow(supabase: any, id: string): Promise<TimerRow> {
  const { data, error } = await supabase
    .from("attendance_sessions")
    .select(TIMER_COLUMNS)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Session not found");
  return data as TimerRow;
}

export const startSessionTimer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SessionTimer> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const row = await loadRow(supabase, data.id);
    if (row.live_state === "running") return toTimer(row, Date.now());
    if (row.live_state === "ended") throw new Error("This session has already been completed.");

    // Attendance is mandatory before the clock starts.
    if (row.live_state === "not_started") {
      const { count, error: recErr } = await supabase
        .from("attendance_records")
        .select("id", { count: "exact", head: true })
        .eq("session_id", data.id);
      if (recErr) throw new Error(recErr.message);
      if (!count) {
        throw new Error("Mark attendance for this session before starting it.");
      }
    }


    const { data: other, error: otherErr } = await supabase
      .from("attendance_sessions")
      .select("id,title")
      .is("deleted_at", null)
      .eq("live_state", "running")
      .neq("id", data.id)
      .limit(1);
    if (otherErr) throw new Error(otherErr.message);
    if ((other ?? []).length) {
      throw new Error(
        `Another session is already running: ${(other as { title: string }[])[0]!.title}. End or pause it first.`,
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from("attendance_sessions")
      .update({
        live_state: "running",
        started_at: row.started_at ?? nowIso,
        last_resumed_at: nowIso,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select(TIMER_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toTimer(updated as TimerRow, Date.now());
  });

export const pauseSessionTimer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SessionTimer> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const row = await loadRow(supabase, data.id);
    if (row.live_state !== "running") return toTimer(row, Date.now());
    const accumulated = elapsedOf(row, Date.now());
    const { data: updated, error } = await supabase
      .from("attendance_sessions")
      .update({
        live_state: "paused",
        accumulated_seconds: accumulated,
        last_resumed_at: null,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select(TIMER_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toTimer(updated as TimerRow, Date.now());
  });

export const resumeSessionTimer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SessionTimer> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const row = await loadRow(supabase, data.id);
    if (row.live_state === "ended") throw new Error("This session has already been completed.");
    if (row.live_state === "running") return toTimer(row, Date.now());
    const nowIso = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from("attendance_sessions")
      .update({
        live_state: "running",
        started_at: row.started_at ?? nowIso,
        last_resumed_at: nowIso,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select(TIMER_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toTimer(updated as TimerRow, Date.now());
  });

export const endSessionTimer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }): Promise<SessionTimer> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const row = await loadRow(supabase, data.id);
    if (row.live_state === "ended") return toTimer(row, Date.now());
    if (row.live_state === "not_started") throw new Error("This session was never started.");

    const nowMs = Date.now();
    const totalSeconds = elapsedOf(row, nowMs);
    const minutes = Math.max(1, Math.round(totalSeconds / 60));
    const { data: updated, error } = await supabase
      .from("attendance_sessions")
      .update({
        live_state: "ended",
        accumulated_seconds: totalSeconds,
        last_resumed_at: null,
        ended_at: new Date(nowMs).toISOString(),
        duration_minutes: minutes,
        updated_by: userId,
      })
      .eq("id", data.id)
      .select(TIMER_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toTimer(updated as TimerRow, Date.now());
  });

/**
 * Manual correction of a session's real times — for when a coach forgot to end
 * the session and the automatic clock kept running (or never ran at all).
 * The automatic timer stays the primary path; this is the after-the-fact fix.
 * Duration used by sRPE / load is derived from the corrected start/end unless
 * an explicit duration override is given.
 */
export const adjustSessionTiming = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      id: string;
      started_at: string | null;
      ended_at: string | null;
      duration_minutes?: number | null;
    }) => input,
  )
  .handler(async ({ data, context }): Promise<SessionTimer> => {
    const { supabase, userId } = context;
    await requirePermission(supabase, userId, "attendance.manage");
    const row = await loadRow(supabase, data.id);

    const startMs = data.started_at ? new Date(data.started_at).getTime() : null;
    const endMs = data.ended_at ? new Date(data.ended_at).getTime() : null;
    if (data.started_at && Number.isNaN(startMs!)) throw new Error("Invalid start time.");
    if (data.ended_at && Number.isNaN(endMs!)) throw new Error("Invalid end time.");
    if (startMs != null && endMs != null && endMs <= startMs) {
      throw new Error("End time must be after the start time.");
    }
    if (startMs != null && endMs != null && endMs - startMs > 12 * 60 * 60 * 1000) {
      throw new Error("A session cannot be longer than 12 hours.");
    }
    if (endMs != null && endMs > Date.now() + 60_000) {
      throw new Error("End time cannot be in the future.");
    }

    const override =
      data.duration_minutes == null || data.duration_minutes === 0 ? null : data.duration_minutes;
    if (override != null && (override < 1 || override > 720)) {
      throw new Error("Duration must be between 1 and 720 minutes.");
    }

    const patch: {
      updated_by: string;
      started_at?: string | null;
      ended_at?: string | null;
      live_state?: SessionLiveState;
      last_resumed_at?: string | null;
      accumulated_seconds?: number;
      duration_minutes?: number | null;
    } = { updated_by: userId };
    if (data.started_at !== undefined) patch.started_at = data.started_at;

    if (endMs != null) {
      const seconds =
        startMs != null
          ? Math.floor((endMs - startMs) / 1000)
          : (override ?? Math.round((row.accumulated_seconds ?? 0) / 60)) * 60;
      patch.ended_at = new Date(endMs).toISOString();
      patch.live_state = "ended";
      patch.last_resumed_at = null;
      patch.accumulated_seconds = Math.max(0, seconds);
      patch.duration_minutes = override ?? Math.max(1, Math.round(seconds / 60));
    } else if (override != null) {
      // No end time yet (session still open) — record the intended duration only.
      patch.duration_minutes = override;
    }

    const { data: updated, error } = await supabase
      .from("attendance_sessions")
      .update(patch)
      .eq("id", data.id)
      .select(TIMER_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return toTimer(updated as TimerRow, Date.now());
  });
