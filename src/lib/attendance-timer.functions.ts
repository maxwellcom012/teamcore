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
    return ((data ?? []) as TimerRow[]).map((r) => toTimer(r, now));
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
