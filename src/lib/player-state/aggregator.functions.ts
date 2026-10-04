import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  computePlayerState,
  dateRange,
  isoDaysAgo,
  type DayPoint,
  type PlayerStateMetrics,
} from "@/lib/player-state/metrics.shared";

/* -------------------------------------------------------------- */
/* Types returned to clients                                      */
/* -------------------------------------------------------------- */

export type PlayerStateResponse = PlayerStateMetrics & {
  playerId: string;
  playerName: string | null;
  windowFrom: string;
  windowTo: string;
  /** Team mean sRPE load per day (submitted sessions only). */
  teamMeanLoadByDate: Record<string, number>;
};

export type SquadStateRow = {
  playerId: string;
  playerName: string;
  jerseyNumber: number | null;
  state: PlayerStateMetrics["state"];
  readiness: number | null;
  acwr: number | null;
  monotony: number | null;
  weeklyLoad: number;
  weeklyAdjusted: number;
  compliance: number; // 0..1
  complianceBand: "green" | "amber" | "red";
  loadConfidence: PlayerStateMetrics["load"]["confidence"];
  readinessConfidence: PlayerStateMetrics["readiness"]["confidence"];
  reason: string;
};

export type SquadStateResponse = {
  windowFrom: string;
  windowTo: string;
  rows: SquadStateRow[];
  wellnessActive: boolean;
  counts: { optimal: number; caution: number; highRisk: number };
};

/* -------------------------------------------------------------- */
/* Shared data-loading helpers                                    */
/* -------------------------------------------------------------- */

type WellnessRow = { player_id: string; submission_date: string; score: number | null };
type SrpeRow = {
  player_id: string;
  session_date: string;
  session_load: number | null;
  attendance_session_id: string | null;
};
type AttendanceRow = {
  player_id: string;
  status: string;
  session: { id: string; session_date: string; deleted_at: string | null };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadRawData(supabase: any, playerIds: string[], from: string, to: string) {
  const [wellnessRes, srpeRes, attRes] = await Promise.all([
    supabase
      .from("wellness_submissions")
      .select("player_id,submission_date,score")
      .in("player_id", playerIds)
      .gte("submission_date", from)
      .lte("submission_date", to),
    supabase
      .from("srpe_submissions")
      .select("player_id,session_date,session_load,attendance_session_id")
      .in("player_id", playerIds)
      .gte("session_date", from)
      .lte("session_date", to),
    supabase
      .from("attendance_records")
      .select("player_id,status,session:attendance_sessions!inner(id,session_date,deleted_at)")
      .in("player_id", playerIds)
      .in("status", ["present", "late"])
      .is("session.deleted_at", null)
      .gte("session.session_date", from)
      .lte("session.session_date", to),
  ]);
  if (wellnessRes.error) throw new Error(wellnessRes.error.message);
  if (srpeRes.error) throw new Error(srpeRes.error.message);
  if (attRes.error) throw new Error(attRes.error.message);

  return {
    wellness: (wellnessRes.data ?? []) as WellnessRow[],
    srpe: (srpeRes.data ?? []) as SrpeRow[],
    attendance: (attRes.data ?? []) as unknown as AttendanceRow[],
  };
}

function buildDayPoints(
  playerId: string,
  from: string,
  to: string,
  wellness: WellnessRow[],
  srpe: SrpeRow[],
  attendance: AttendanceRow[],
): DayPoint[] {
  const days = dateRange(from, to);
  const wByDate = new Map<string, number | null>();
  for (const w of wellness.filter((r) => r.player_id === playerId)) {
    wByDate.set(w.submission_date, w.score === null ? null : Number(w.score));
  }
  const loadByDate = new Map<string, number>();
  for (const s of srpe.filter((r) => r.player_id === playerId)) {
    const v = Number(s.session_load ?? 0);
    loadByDate.set(s.session_date, (loadByDate.get(s.session_date) ?? 0) + v);
  }
  const attendedByDate = new Set<string>();
  for (const a of attendance.filter((r) => r.player_id === playerId)) {
    attendedByDate.add(a.session.session_date);
  }

  return days.map((date) => {
    const sessionExpected = attendedByDate.has(date);
    const load = loadByDate.get(date) ?? 0;
    return {
      date,
      load,
      sessionExpected,
      srpeSubmitted: load > 0,
      wellness: wByDate.has(date) ? wByDate.get(date)! : null,
      wellnessSubmitted: wByDate.has(date),
    };
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function wellnessModuleActive(supabase: any): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_module_active", { _module: "wellness" });
  if (error) return true;
  return data !== false;
}

function buildTeamMeanLoadByDate(srpe: SrpeRow[]): Record<string, number> {
  const acc: Record<string, { total: number; n: number }> = {};
  for (const s of srpe) {
    const v = Number(s.session_load ?? 0);
    if (v <= 0) continue;
    const bucket = acc[s.session_date] ?? { total: 0, n: 0 };
    bucket.total += v;
    bucket.n += 1;
    acc[s.session_date] = bucket;
  }
  const out: Record<string, number> = {};
  for (const [d, b] of Object.entries(acc)) out[d] = b.total / b.n;
  return out;
}

/* -------------------------------------------------------------- */
/* Server functions                                               */
/* -------------------------------------------------------------- */

export const getPlayerState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; days?: number } | undefined) => ({
    playerId: String(input?.playerId ?? ""),
    days: Math.min(90, Math.max(14, Number(input?.days ?? 30))),
  }))
  .handler(async ({ data, context }): Promise<PlayerStateResponse> => {
    if (!data.playerId) throw new Error("playerId required");
    const { supabase, userId } = context;

    // Access control: player themselves OR staff w/ any of these perms
    const { data: player, error: playerErr } = await supabase
      .from("players")
      .select("id,full_name,profile_id")
      .eq("id", data.playerId)
      .is("deleted_at", null)
      .maybeSingle();
    if (playerErr) throw new Error(playerErr.message);
    if (!player) throw new Error("Player not found");

    if (player.profile_id !== userId) {
      await requireAnyPermission(supabase, userId, [
        "players.view",
        "players.manage",
        "wellness.view",
        "wellness.manage",
        "srpe.view",
        "srpe.manage",
      ]);
    }

    const to = new Date().toISOString().slice(0, 10);
    const from = isoDaysAgo(data.days - 1);
    // Load 27 extra days so the rolling 28-day chronic window is complete on day one.
    const loadFrom = isoDaysAgo(data.days - 1 + 27);

    const [{ wellness, srpe, attendance }, wellnessActive, teamRes] = await Promise.all([
      loadRawData(supabase, [data.playerId], loadFrom, to),
      wellnessModuleActive(supabase),
      supabase
        .from("srpe_submissions")
        .select("player_id,session_date,session_load,attendance_session_id")
        .gte("session_date", loadFrom)
        .lte("session_date", to),
    ]);
    const teamMean = buildTeamMeanLoadByDate((teamRes.data ?? []) as SrpeRow[]);

    const points = buildDayPoints(data.playerId, loadFrom, to, wellnessActive ? wellness : [], srpe, attendance);
    const full = computePlayerState(
      points,
      wellnessActive
        ? wellness.map((w) => ({
            date: w.submission_date,
            score: w.score === null ? null : Number(w.score),
          }))
        : [],
      teamMean,
      { wellnessActive },
    );
    // Compliance + strain series are reported for the requested window only.
    const windowMetrics = computePlayerState(
      points.filter((p) => p.date >= from),
      wellnessActive
        ? wellness.map((w) => ({ date: w.submission_date, score: w.score === null ? null : Number(w.score) }))
        : [],
      teamMean,
      { wellnessActive },
    );
    const metrics = {
      ...full,
      daily: full.daily.filter((d) => d.date >= from),
      acwrSeries: full.acwrSeries.filter((d) => d.date >= from),
      load: { ...full.load, weeklyStrainSeries: windowMetrics.load.weeklyStrainSeries },
      compliance: windowMetrics.compliance,
    };
    const teamMeanLoadByDate: Record<string, number> = {};
    for (const [d, v] of Object.entries(teamMean)) if (d >= from) teamMeanLoadByDate[d] = Math.round(v);

    return {
      ...metrics,
      teamMeanLoadByDate,
      playerId: data.playerId,
      playerName: player.full_name,
      windowFrom: from,
      windowTo: to,
    };
  });

export const getSquadState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days?: number } | undefined) => ({
    days: Math.min(60, Math.max(14, Number(input?.days ?? 28))),
  }))
  .handler(async ({ data, context }): Promise<SquadStateResponse> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "wellness.view",
      "srpe.view",
      "wellness.manage",
      "srpe.manage",
    ]);

    const to = new Date().toISOString().slice(0, 10);
    const from = isoDaysAgo(data.days - 1);

    const { data: players, error: playersErr } = await supabase
      .from("players")
      .select("id,full_name,jersey_number")
      .is("deleted_at", null)
      .order("last_name");
    if (playersErr) throw new Error(playersErr.message);
    const roster = (players ?? []) as Array<{
      id: string;
      full_name: string;
      jersey_number: number | null;
    }>;
    if (roster.length === 0) {
      return {
        windowFrom: from,
        windowTo: to,
        rows: [],
        wellnessActive: true,
        counts: { optimal: 0, caution: 0, highRisk: 0 },
      };
    }

    const ids = roster.map((p) => p.id);
    const [{ wellness, srpe, attendance }, wellnessActive] = await Promise.all([
      loadRawData(supabase, ids, from, to),
      wellnessModuleActive(supabase),
    ]);
    const teamMean = buildTeamMeanLoadByDate(srpe);

    const rows: SquadStateRow[] = roster.map((p) => {
      const points = buildDayPoints(p.id, from, to, wellnessActive ? wellness : [], srpe, attendance);
      const history = (wellnessActive ? wellness : [])
        .filter((w) => w.player_id === p.id)
        .map((w) => ({
          date: w.submission_date,
          score: w.score === null ? null : Number(w.score),
        }));
      const m = computePlayerState(points, history, teamMean, { wellnessActive });
      return {
        playerId: p.id,
        playerName: p.full_name,
        jerseyNumber: p.jersey_number,
        state: m.state,
        readiness: m.readiness.score,
        acwr: m.load.acwr,
        monotony: m.load.monotony,
        weeklyLoad: m.load.acute7d,
        weeklyAdjusted: m.adjusted.weeklyAdjusted,
        compliance: m.compliance.overall,
        complianceBand: m.compliance.band,
        loadConfidence: m.load.confidence,
        readinessConfidence: m.readiness.confidence,
        reason: m.reasons[0] ?? "",
      };
    });

    // Sort: high-risk → caution → optimal
    const order = { "high-risk": 0, caution: 1, optimal: 2 } as const;
    rows.sort((a, b) => order[a.state] - order[b.state]);

    const counts = rows.reduce(
      (acc, r) => {
        if (r.state === "high-risk") acc.highRisk += 1;
        else if (r.state === "caution") acc.caution += 1;
        else acc.optimal += 1;
        return acc;
      },
      { optimal: 0, caution: 0, highRisk: 0 },
    );

    return { windowFrom: from, windowTo: to, rows, wellnessActive, counts };
  });
