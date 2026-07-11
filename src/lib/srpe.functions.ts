import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

export type SrpeSessionType = "training" | "match";

/* -------------------- Types -------------------- */

export type SrpeSessionQueueItem = {
  session_id: string;
  session_date: string;
  session_type: SrpeSessionType;
  title: string;
  duration_minutes: number | null;
  attendance_status: string;
  submitted: boolean;
  rpe: number | null;
  session_load: number | null;
};

export type SrpeSubmissionRow = {
  id: string;
  player_id: string;
  player_name: string;
  attendance_session_id: string | null;
  session_date: string;
  session_type: SrpeSessionType;
  duration_minutes: number;
  rpe: number;
  session_load: number;
  notes: string | null;
  submitted_at: string;
};

export type LoadDailyPoint = { date: string; load: number };
export type LoadWeeklyPoint = { week: string; load: number; sessions: number };

export type PlayerLoadAnalytics = {
  totals: {
    sessions: number;
    total_load: number;
  };
  acute_7d: number;
  chronic_28d: number;
  chronic_daily_avg: number;
  acwr: number | null;
  weekly_load: number;
  monotony: number | null;
  strain: number | null;
  risk: {
    acwr_flag: "low" | "ok" | "high" | "very_high" | null;
    monotony_flag: "ok" | "high" | null;
    overall: "low" | "moderate" | "high";
  };
  daily: LoadDailyPoint[];
  weekly: LoadWeeklyPoint[];
  recent: SrpeSubmissionRow[];
};

export type TeamLoadDashboardRow = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  acute_7d: number;
  chronic_28d: number;
  chronic_daily_avg: number;
  acwr: number | null;
  monotony: number | null;
  strain: number | null;
  weekly_load: number;
  risk: "low" | "moderate" | "high";
};

export type TeamLoadDashboard = {
  team_avg_acute: number;
  team_avg_chronic: number;
  team_avg_acwr: number | null;
  high_risk_count: number;
  moderate_risk_count: number;
  rows: TeamLoadDashboardRow[];
};

/* -------------------- Helpers -------------------- */

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
function isoWeek(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((target.getTime() - firstThursday.getTime()) / 86400000 -
        3 +
        ((firstThursday.getUTCDay() + 6) % 7)) /
        7,
    );
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
function currentIsoWeek(): string {
  return isoWeek(todayIso());
}
function computeAcwr(acute7d: number, chronic28d: number): number | null {
  if (chronic28d <= 0) return null;
  const chronicDaily = chronic28d / 28;
  const acuteDaily = acute7d / 7;
  if (chronicDaily <= 0) return null;
  return Math.round((acuteDaily / chronicDaily) * 100) / 100;
}
function computeMonotony(dailyLoads: number[]): number | null {
  const n = dailyLoads.length;
  if (n < 2) return null;
  const mean = dailyLoads.reduce((a, b) => a + b, 0) / n;
  if (mean <= 0) return null;
  const variance =
    dailyLoads.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const stdev = Math.sqrt(variance);
  if (stdev <= 0) return null;
  return Math.round((mean / stdev) * 100) / 100;
}
function acwrFlag(acwr: number | null) {
  if (acwr === null) return null;
  if (acwr < 0.8) return "low" as const;
  if (acwr <= 1.3) return "ok" as const;
  if (acwr <= 1.5) return "high" as const;
  return "very_high" as const;
}
function monotonyFlag(m: number | null) {
  if (m === null) return null;
  return m >= 2 ? ("high" as const) : ("ok" as const);
}
function overallRisk(acwr: number | null, m: number | null): "low" | "moderate" | "high" {
  const af = acwrFlag(acwr);
  const mf = monotonyFlag(m);
  if (af === "very_high") return "high";
  if (af === "low" || af === "high" || mf === "high") return "moderate";
  return "low";
}

/* -------------------- Player self: queue & mine -------------------- */

/**
 * Returns the last 30 days of attendance sessions the caller (if a player) attended,
 * annotated with whether an sRPE submission exists.
 */
export const getMySrpeQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SrpeSessionQueueItem[]> => {
    const { supabase, userId } = context;
    // Locate player row for the caller
    const { data: player, error: playerErr } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (playerErr) throw new Error(playerErr.message);
    if (!player) return [];

    const from = isoDaysAgo(30);

    const { data: records, error: recErr } = await supabase
      .from("attendance_records")
      .select(
        "status,session:attendance_sessions!inner(id,session_date,session_type,title,duration_minutes,deleted_at)",
      )
      .eq("player_id", player.id)
      .in("status", ["present", "late"])
      .is("session.deleted_at", null)
      .gte("session.session_date", from);
    if (recErr) throw new Error(recErr.message);

    type Rec = {
      status: string;
      session: {
        id: string;
        session_date: string;
        session_type: SrpeSessionType;
        title: string;
        duration_minutes: number | null;
      };
    };
    const rows = (records ?? []) as unknown as Rec[];
    const sessionIds = rows.map((r) => r.session.id);

    const { data: subs, error: subErr } = sessionIds.length
      ? await supabase
          .from("srpe_submissions")
          .select("id,attendance_session_id,rpe,session_load")
          .eq("player_id", player.id)
          .in("attendance_session_id", sessionIds)
      : { data: [], error: null };
    if (subErr) throw new Error(subErr.message);
    const subMap = new Map<
      string,
      { id: string; rpe: number; session_load: number | null }
    >();
    for (const s of (subs ?? []) as Array<{
      id: string;
      attendance_session_id: string;
      rpe: number;
      session_load: number | null;
    }>) {
      if (s.attendance_session_id) subMap.set(s.attendance_session_id, s);
    }

    return rows
      .map((r) => {
        const sub = subMap.get(r.session.id);
        return {
          session_id: r.session.id,
          session_date: r.session.session_date,
          session_type: r.session.session_type,
          title: r.session.title,
          duration_minutes: r.session.duration_minutes,
          attendance_status: r.status,
          submitted: !!sub,
          rpe: sub?.rpe ?? null,
          session_load: sub?.session_load ?? null,
        };
      })
      .sort((a, b) => (a.session_date < b.session_date ? 1 : -1));
  });

/* -------------------- Submit sRPE -------------------- */

export const submitSrpe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { attendance_session_id: string; rpe: number; notes?: string | null }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.rpe < 0 || data.rpe > 10 || !Number.isFinite(data.rpe)) {
      throw new Error("RPE must be between 0 and 10");
    }

    // Load session (title, date, type, duration) — requires session to have duration_minutes
    const { data: session, error: sErr } = await supabase
      .from("attendance_sessions")
      .select("id,session_date,session_type,duration_minutes,season_id,deleted_at")
      .eq("id", data.attendance_session_id)
      .maybeSingle();
    if (sErr) throw new Error(sErr.message);
    if (!session || session.deleted_at) throw new Error("Session not found");
    if (!session.duration_minutes || session.duration_minutes <= 0) {
      throw new Error(
        "This session has no duration set. Ask a coach to add duration to the attendance session before submitting RPE.",
      );
    }

    // Locate caller's player row
    const { data: player, error: pErr } = await supabase
      .from("players")
      .select("id")
      .eq("profile_id", userId)
      .is("deleted_at", null)
      .maybeSingle();
    if (pErr) throw new Error(pErr.message);
    if (!player) throw new Error("Only players can submit RPE for themselves");

    // Verify the player actually attended
    const { data: attendance, error: aErr } = await supabase
      .from("attendance_records")
      .select("status")
      .eq("session_id", session.id)
      .eq("player_id", player.id)
      .maybeSingle();
    if (aErr) throw new Error(aErr.message);
    if (!attendance || (attendance.status !== "present" && attendance.status !== "late")) {
      throw new Error("You must be marked present or late to submit RPE for this session");
    }

    // Upsert on unique(player_id, session_date, session_type, attendance_session_id)
    const payload = {
      player_id: player.id,
      season_id: session.season_id,
      attendance_session_id: session.id,
      session_date: session.session_date,
      session_type: session.session_type as SrpeSessionType,
      duration_minutes: session.duration_minutes,
      rpe: Math.round(data.rpe),
      notes: data.notes ?? null,
      submitted_by: userId,
      updated_by: userId,
    };

    const { error: upErr } = await supabase
      .from("srpe_submissions")
      .upsert(payload, {
        onConflict: "player_id,session_date,session_type,attendance_session_id",
      });
    if (upErr) throw new Error(upErr.message);
    return { ok: true };
  });

/* -------------------- Session-level admin view -------------------- */

export const listSessionSrpe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ data, context }): Promise<SrpeSubmissionRow[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "load.view",
      "attendance.view",
      "attendance.manage",
    ]);

    const { data: rows, error } = await supabase
      .from("srpe_submissions")
      .select(
        "id,player_id,attendance_session_id,session_date,session_type,duration_minutes,rpe,session_load,notes,submitted_at,player:players!inner(full_name)",
      )
      .eq("attendance_session_id", data.sessionId)
      .order("submitted_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((rows ?? []) as unknown as Array<
      Omit<SrpeSubmissionRow, "player_name"> & { player: { full_name: string } }
    >).map((r) => ({
      id: r.id,
      player_id: r.player_id,
      player_name: r.player.full_name,
      attendance_session_id: r.attendance_session_id,
      session_date: r.session_date,
      session_type: r.session_type,
      duration_minutes: r.duration_minutes,
      rpe: r.rpe,
      session_load: Number(r.session_load ?? 0),
      notes: r.notes,
      submitted_at: r.submitted_at,
    }));
  });

/* -------------------- Player Load Analytics -------------------- */

export const getPlayerLoadAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerLoadAnalytics> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "load.view",
      "players.view",
      "players.manage",
    ]);

    const from = isoDaysAgo(90);
    const { data: rows, error } = await supabase
      .from("srpe_submissions")
      .select(
        "id,player_id,attendance_session_id,session_date,session_type,duration_minutes,rpe,session_load,notes,submitted_at",
      )
      .eq("player_id", data.playerId)
      .gte("session_date", from)
      .order("session_date", { ascending: true });
    if (error) throw new Error(error.message);

    const subs = ((rows ?? []) as Array<{
      id: string;
      player_id: string;
      attendance_session_id: string | null;
      session_date: string;
      session_type: SrpeSessionType;
      duration_minutes: number;
      rpe: number;
      session_load: number | null;
      notes: string | null;
      submitted_at: string;
    }>).map((r) => ({ ...r, session_load: Number(r.session_load ?? 0) }));

    // Daily loads for last 30 days (dense)
    const byDate = new Map<string, number>();
    for (const s of subs) {
      byDate.set(s.session_date, (byDate.get(s.session_date) ?? 0) + s.session_load);
    }
    const daily: LoadDailyPoint[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = isoDaysAgo(i);
      daily.push({ date: d, load: Math.round((byDate.get(d) ?? 0) * 100) / 100 });
    }

    // Weekly loads (last 12 ISO weeks)
    const wkMap = new Map<string, { load: number; sessions: number }>();
    for (const s of subs) {
      const w = isoWeek(s.session_date);
      const cur = wkMap.get(w) ?? { load: 0, sessions: 0 };
      cur.load += s.session_load;
      cur.sessions += 1;
      wkMap.set(w, cur);
    }
    const weekly: LoadWeeklyPoint[] = Array.from(wkMap.entries())
      .map(([week, v]) => ({
        week,
        load: Math.round(v.load * 100) / 100,
        sessions: v.sessions,
      }))
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-12);

    // Acute (7d) and chronic (28d) sums
    const cutoff7 = isoDaysAgo(6); // trailing 7 days inclusive
    const cutoff28 = isoDaysAgo(27);
    let acute = 0;
    let chronic = 0;
    for (const s of subs) {
      if (s.session_date >= cutoff28) chronic += s.session_load;
      if (s.session_date >= cutoff7) acute += s.session_load;
    }

    const currentWeek = currentIsoWeek();
    const weeklyLoad = wkMap.get(currentWeek)?.load ?? 0;

    // Monotony over last 7 daily loads
    const last7 = daily.slice(-7).map((d) => d.load);
    const monotony = computeMonotony(last7);
    const acwr = computeAcwr(acute, chronic);
    const strain = monotony !== null ? Math.round(weeklyLoad * monotony * 100) / 100 : null;

    const recent = subs.slice(-20).reverse().map((s) => ({
      id: s.id,
      player_id: s.player_id,
      player_name: "",
      attendance_session_id: s.attendance_session_id,
      session_date: s.session_date,
      session_type: s.session_type,
      duration_minutes: s.duration_minutes,
      rpe: s.rpe,
      session_load: s.session_load,
      notes: s.notes,
      submitted_at: s.submitted_at,
    }));

    return {
      totals: { sessions: subs.length, total_load: Math.round(subs.reduce((a, s) => a + s.session_load, 0)) },
      acute_7d: Math.round(acute),
      chronic_28d: Math.round(chronic),
      chronic_daily_avg: Math.round((chronic / 28) * 100) / 100,
      acwr,
      weekly_load: Math.round(weeklyLoad),
      monotony,
      strain,
      risk: {
        acwr_flag: acwrFlag(acwr),
        monotony_flag: monotonyFlag(monotony),
        overall: overallRisk(acwr, monotony),
      },
      daily,
      weekly,
      recent,
    };
  });

/* -------------------- Team Dashboard -------------------- */

export const getTeamLoadDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TeamLoadDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "srpe.view",
      "srpe.manage",
      "load.view",
      "players.view",
      "players.manage",
    ]);

    const from = isoDaysAgo(28);
    const [subsRes, playersRes] = await Promise.all([
      supabase
        .from("srpe_submissions")
        .select("player_id,session_date,session_load")
        .gte("session_date", from),
      supabase
        .from("players")
        .select("id,full_name,jersey_number")
        .is("deleted_at", null),
    ]);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (playersRes.error) throw new Error(playersRes.error.message);

    const players = (playersRes.data ?? []) as Array<{
      id: string;
      full_name: string;
      jersey_number: number | null;
    }>;
    const subs = (subsRes.data ?? []) as Array<{
      player_id: string;
      session_date: string;
      session_load: number | null;
    }>;

    const cutoff7 = isoDaysAgo(6);
    const currentWeek = currentIsoWeek();

    type Agg = { acute: number; chronic: number; weekly: number; daily: Map<string, number> };
    const map = new Map<string, Agg>();
    for (const p of players) {
      map.set(p.id, { acute: 0, chronic: 0, weekly: 0, daily: new Map() });
    }
    for (const s of subs) {
      const a = map.get(s.player_id);
      if (!a) continue;
      const load = Number(s.session_load ?? 0);
      a.chronic += load;
      if (s.session_date >= cutoff7) a.acute += load;
      if (isoWeek(s.session_date) === currentWeek) a.weekly += load;
      a.daily.set(s.session_date, (a.daily.get(s.session_date) ?? 0) + load);
    }

    const rows: TeamLoadDashboardRow[] = players.map((p) => {
      const a = map.get(p.id)!;
      // Build last-7-day dense array
      const last7: number[] = [];
      for (let i = 6; i >= 0; i--) {
        last7.push(a.daily.get(isoDaysAgo(i)) ?? 0);
      }
      const monotony = computeMonotony(last7);
      const acwr = computeAcwr(a.acute, a.chronic);
      const strain = monotony !== null ? Math.round(a.weekly * monotony * 100) / 100 : null;
      return {
        player_id: p.id,
        player_name: p.full_name,
        jersey_number: p.jersey_number,
        acute_7d: Math.round(a.acute),
        chronic_28d: Math.round(a.chronic),
        chronic_daily_avg: Math.round((a.chronic / 28) * 100) / 100,
        acwr,
        monotony,
        strain,
        weekly_load: Math.round(a.weekly),
        risk: overallRisk(acwr, monotony),
      };
    });

    const withData = rows.filter((r) => r.chronic_28d > 0 || r.acute_7d > 0);
    const teamAvgAcute =
      withData.length > 0
        ? Math.round(withData.reduce((s, r) => s + r.acute_7d, 0) / withData.length)
        : 0;
    const teamAvgChronic =
      withData.length > 0
        ? Math.round(withData.reduce((s, r) => s + r.chronic_28d, 0) / withData.length)
        : 0;
    const acwrs = withData.map((r) => r.acwr).filter((v): v is number => v !== null);
    const teamAvgAcwr =
      acwrs.length > 0
        ? Math.round((acwrs.reduce((a, b) => a + b, 0) / acwrs.length) * 100) / 100
        : null;

    return {
      team_avg_acute: teamAvgAcute,
      team_avg_chronic: teamAvgChronic,
      team_avg_acwr: teamAvgAcwr,
      high_risk_count: rows.filter((r) => r.risk === "high").length,
      moderate_risk_count: rows.filter((r) => r.risk === "moderate").length,
      rows: rows.sort((a, b) => (b.acute_7d - a.acute_7d)),
    };
  });
