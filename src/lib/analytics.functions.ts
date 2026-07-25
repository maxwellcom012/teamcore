import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";

/* -------------------- Wellness Analytics -------------------- */

export type WellnessTrendPoint = {
  date: string;
  score: number | null;
};

export type WellnessWeeklyPoint = {
  week: string; // yyyy-ww
  avg_score: number | null;
};

export type WellnessRollingPoint = {
  date: string;
  avg7: number | null;
};

export type PlayerWellnessAnalytics = {
  latest: { date: string; score: number | null; band: "green" | "amber" | "red" | null } | null;
  avg7: number | null;
  avg28: number | null;
  prev7: number | null;
  trend: "improving" | "stable" | "declining" | null;
  daily: WellnessTrendPoint[];
  rolling7: WellnessRollingPoint[];
  weekly: WellnessWeeklyPoint[];
  distribution: { green: number; amber: number; red: number };
  thresholds: { green: number; amber: number };
};

function bandOf(
  score: number | null,
  th: { green: number; amber: number },
): "green" | "amber" | "red" | null {
  if (score === null) return null;
  if (score < th.amber) return "red";
  if (score < th.green) return "amber";
  return "green";
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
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

export const getPlayerWellnessAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerWellnessAnalytics> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "wellness.view",
      "wellness.manage",
      "players.view",
      "players.manage",
    ]);

    const from = isoDaysAgo(90);
    const [subsRes, settingRes] = await Promise.all([
      supabase
        .from("wellness_submissions")
        .select("id,submission_date,score")
        .eq("player_id", data.playerId)
        .gte("submission_date", from)
        .order("submission_date", { ascending: true }),
      supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
    ]);
    if (subsRes.error) throw new Error(subsRes.error.message);
    const cfg = (settingRes.data?.value ?? {}) as {
      thresholds?: { green?: number; amber?: number };
    };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };
    const subs = (subsRes.data ?? []) as Array<{
      id: string;
      submission_date: string;
      score: number | null;
    }>;

    const byDate = new Map<string, number | null>();
    for (const s of subs) byDate.set(s.submission_date, s.score);

    const daily: WellnessTrendPoint[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = isoDaysAgo(i);
      daily.push({ date: day, score: byDate.has(day) ? (byDate.get(day) ?? null) : null });
    }

    // weekly avg (last 12 weeks)
    const weekBuckets = new Map<string, { sum: number; n: number }>();
    for (const s of subs) {
      if (s.score === null) continue;
      const w = isoWeek(s.submission_date);
      const b = weekBuckets.get(w) ?? { sum: 0, n: 0 };
      b.sum += Number(s.score);
      b.n += 1;
      weekBuckets.set(w, b);
    }
    const weekly: WellnessWeeklyPoint[] = Array.from(weekBuckets.entries())
      .map(([week, b]) => ({
        week,
        avg_score: b.n > 0 ? Math.round((b.sum / b.n) * 100) / 100 : null,
      }))
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-12);

    // avg7, prev7, avg28
    const cutoff7 = isoDaysAgo(7);
    const cutoff14 = isoDaysAgo(14);
    const cutoff28 = isoDaysAgo(28);
    let sum7 = 0,
      n7 = 0,
      sumPrev7 = 0,
      nPrev7 = 0,
      sum28 = 0,
      n28 = 0;
    let green = 0,
      amber = 0,
      red = 0;
    for (const s of subs) {
      if (s.score === null) continue;
      const score = Number(s.score);
      if (s.submission_date >= cutoff28) {
        sum28 += score;
        n28 += 1;
        const b = bandOf(score, thresholds);
        if (b === "green") green++;
        else if (b === "amber") amber++;
        else if (b === "red") red++;
      }
      if (s.submission_date >= cutoff7) {
        sum7 += score;
        n7 += 1;
      } else if (s.submission_date >= cutoff14) {
        sumPrev7 += score;
        nPrev7 += 1;
      }
    }

    const avg7 = n7 > 0 ? Math.round((sum7 / n7) * 100) / 100 : null;
    const prev7 = nPrev7 > 0 ? Math.round((sumPrev7 / nPrev7) * 100) / 100 : null;
    let trend: PlayerWellnessAnalytics["trend"] = null;
    if (avg7 !== null && prev7 !== null) {
      const d = avg7 - prev7;
      trend = d > 3 ? "improving" : d < -3 ? "declining" : "stable";
    }

    // Rolling 7-day average over the daily window
    const rolling7: WellnessRollingPoint[] = daily.map((_, idx) => {
      const window = daily.slice(Math.max(0, idx - 6), idx + 1).filter((p) => p.score !== null);
      const avg =
        window.length > 0
          ? Math.round((window.reduce((a, p) => a + Number(p.score), 0) / window.length) * 100) /
            100
          : null;
      return { date: daily[idx].date, avg7: avg };
    });

    const latest = subs.length
      ? (() => {
          const last = subs[subs.length - 1];
          return {
            date: last.submission_date,
            score: last.score,
            band: bandOf(last.score, thresholds),
          };
        })()
      : null;

    return {
      latest,
      avg7,
      avg28: n28 > 0 ? Math.round((sum28 / n28) * 100) / 100 : null,
      prev7,
      trend,
      daily,
      rolling7,
      weekly,
      distribution: { green, amber, red },
      thresholds,
    };
  });

/* -------------------- Attendance Analytics -------------------- */

export type AttendanceTrendPoint = {
  date: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  injured: number;
};

export type PlayerAttendanceAnalytics = {
  totals: {
    present: number;
    late: number;
    absent: number;
    excused: number;
    injured: number;
    total: number;
    attendance_pct: number | null;
  };
  by_type: {
    training: { present: number; total: number };
    match: { present: number; total: number };
  };
  trend: AttendanceTrendPoint[];
};

export const getPlayerAttendanceAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerAttendanceAnalytics> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "attendance.view",
      "attendance.manage",
      "players.view",
      "players.manage",
    ]);

    const { data: rows, error } = await supabase
      .from("attendance_records")
      .select("id,status,session:attendance_sessions!inner(session_date,session_type,deleted_at)")
      .eq("player_id", data.playerId)
      .is("session.deleted_at", null)
      .order("marked_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    type R = {
      status: "present" | "late" | "absent" | "excused" | "injured";
      session: { session_date: string; session_type: "training" | "match" };
    };
    const list = (rows ?? []) as unknown as R[];

    const totals = { present: 0, late: 0, absent: 0, excused: 0, injured: 0 };
    const by_type = {
      training: { present: 0, total: 0 },
      match: { present: 0, total: 0 },
    };
    const dayBuckets = new Map<string, AttendanceTrendPoint>();

    for (const r of list) {
      totals[r.status] += 1;
      const bucket = by_type[r.session.session_type];
      if (bucket) {
        bucket.total += 1;
        if (r.status === "present" || r.status === "late") bucket.present += 1;
      }
      const d = r.session.session_date;
      const p = dayBuckets.get(d) ?? {
        date: d,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        injured: 0,
      };
      p[r.status] += 1;
      dayBuckets.set(d, p);
    }
    const total = list.length;
    const presentish = totals.present + totals.late;
    const attendance_pct = total > 0 ? Math.round((presentish / total) * 100 * 100) / 100 : null;

    const trend = Array.from(dayBuckets.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30);

    return {
      totals: { ...totals, total, attendance_pct },
      by_type,
      trend,
    };
  });

/* -------------------- Injury Analytics -------------------- */

export type PlayerInjuryAnalytics = {
  totals: {
    total: number;
    open: number;
    days_unavailable: number;
    current_status: string | null;
  };
  timeline: Array<{
    id: string;
    injury_type: string;
    body_area: string | null;
    severity: string;
    status: string;
    injured_on: string;
    actual_return_date: string | null;
    duration_days: number | null;
  }>;
  availability_distribution: Array<{ state: string; days: number }>;
};

export const getPlayerInjuryAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerInjuryAnalytics> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "injuries.view",
      "injuries.manage",
      "players.view",
      "players.manage",
    ]);

    const [injuriesRes, availRes, currentRes] = await Promise.all([
      supabase
        .from("injuries")
        .select("id,injury_type,body_area,severity,status,injured_on,actual_return_date")
        .eq("player_id", data.playerId)
        .is("deleted_at", null)
        .order("injured_on", { ascending: false }),
      supabase
        .from("player_availability")
        .select("state,effective_from,effective_to")
        .eq("player_id", data.playerId)
        .is("deleted_at", null),
      supabase.rpc("get_current_availability", { _player_id: data.playerId }),
    ]);
    if (injuriesRes.error) throw new Error(injuriesRes.error.message);
    if (availRes.error) throw new Error(availRes.error.message);

    const injuries = (injuriesRes.data ?? []) as Array<{
      id: string;
      injury_type: string;
      body_area: string | null;
      severity: string;
      status: string;
      injured_on: string;
      actual_return_date: string | null;
    }>;

    const availRows = (availRes.data ?? []) as Array<{
      state: string;
      effective_from: string;
      effective_to: string | null;
    }>;

    const now = Date.now();
    const dayMs = 86400000;
    const distMap = new Map<string, number>();
    let days_unavailable = 0;
    for (const row of availRows) {
      const start = new Date(row.effective_from).getTime();
      const end = row.effective_to ? new Date(row.effective_to).getTime() : now;
      const days = Math.max(0, Math.round((end - start) / dayMs));
      distMap.set(row.state, (distMap.get(row.state) ?? 0) + days);
      if (row.state === "injured" || row.state === "unavailable") days_unavailable += days;
    }
    const availability_distribution = Array.from(distMap.entries())
      .map(([state, days]) => ({ state, days }))
      .sort((a, b) => b.days - a.days);

    const timeline = injuries.map((i) => {
      const start = new Date(i.injured_on).getTime();
      const end = i.actual_return_date ? new Date(i.actual_return_date).getTime() : null;
      const duration_days = end !== null ? Math.max(0, Math.round((end - start) / dayMs)) : null;
      return { ...i, duration_days };
    });

    const open = injuries.filter((i) => i.status === "active" || i.status === "recovering").length;

    return {
      totals: {
        total: injuries.length,
        open,
        days_unavailable,
        current_status: (currentRes.data as string | null) ?? null,
      },
      timeline,
      availability_distribution,
    };
  });

/* -------------------- Wellness ↔ Injury Correlation -------------------- */

export type WellnessInjuryCorrelation = {
  window_days: number;
  avg_wellness: number | null;
  red_flag_days: number;
  injury_events: Array<{
    id: string;
    injured_on: string;
    injury_type: string;
    severity: string;
    preceding_red_flags: number; // red-band days in the 3 days before injury
    preceding_avg: number | null; // avg wellness in the 3 days before injury
  }>;
  red_flags_before_injury: number;
  thresholds: { green: number; amber: number };
};

export const getPlayerWellnessInjuryCorrelation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; windowDays?: number }) => input)
  .handler(async ({ data, context }): Promise<WellnessInjuryCorrelation> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "wellness.view",
      "wellness.manage",
      "injuries.view",
      "injuries.manage",
      "players.view",
      "players.manage",
    ]);

    const windowDays = data.windowDays ?? 90;
    const from = isoDaysAgo(windowDays);

    const [subsRes, injRes, settingRes] = await Promise.all([
      supabase
        .from("wellness_submissions")
        .select("submission_date,score")
        .eq("player_id", data.playerId)
        .gte("submission_date", from)
        .order("submission_date", { ascending: true }),
      supabase
        .from("injuries")
        .select("id,injury_type,severity,injured_on")
        .eq("player_id", data.playerId)
        .is("deleted_at", null)
        .gte("injured_on", from)
        .order("injured_on", { ascending: false }),
      supabase.from("site_settings").select("value").eq("key", "wellness_scoring").maybeSingle(),
    ]);
    if (subsRes.error) throw new Error(subsRes.error.message);
    if (injRes.error) throw new Error(injRes.error.message);

    const cfg = (settingRes.data?.value ?? {}) as {
      thresholds?: { green?: number; amber?: number };
    };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };

    const subs = (subsRes.data ?? []) as Array<{ submission_date: string; score: number | null }>;
    const byDate = new Map<string, number>();
    let sum = 0,
      n = 0,
      redFlagDays = 0;
    for (const s of subs) {
      if (s.score === null) continue;
      const score = Number(s.score);
      byDate.set(s.submission_date, score);
      sum += score;
      n += 1;
      if (score < thresholds.amber) redFlagDays += 1;
    }

    const injuries = (injRes.data ?? []) as Array<{
      id: string;
      injury_type: string;
      severity: string;
      injured_on: string;
    }>;

    const dayMs = 86400000;
    let redFlagsBeforeInjury = 0;
    const injury_events = injuries.map((i) => {
      const injuredTs = new Date(i.injured_on + "T00:00:00Z").getTime();
      let preceding_red_flags = 0;
      let pSum = 0;
      let pN = 0;
      for (let k = 1; k <= 3; k++) {
        const d = new Date(injuredTs - k * dayMs).toISOString().slice(0, 10);
        const score = byDate.get(d);
        if (score === undefined) continue;
        pSum += score;
        pN += 1;
        if (score < thresholds.amber) preceding_red_flags += 1;
      }
      redFlagsBeforeInjury += preceding_red_flags;
      return {
        id: i.id,
        injured_on: i.injured_on,
        injury_type: i.injury_type,
        severity: i.severity,
        preceding_red_flags,
        preceding_avg: pN > 0 ? Math.round((pSum / pN) * 100) / 100 : null,
      };
    });

    return {
      window_days: windowDays,
      avg_wellness: n > 0 ? Math.round((sum / n) * 100) / 100 : null,
      red_flag_days: redFlagDays,
      injury_events,
      red_flags_before_injury: redFlagsBeforeInjury,
      thresholds,
    };
  });

/* -------------------- Team Attendance Dashboard -------------------- */

export type TeamAttendanceDashboard = {
  from_date: string;
  to_date: string;
  totals: {
    records: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    injured: number;
    attendance_pct: number | null;
    absence_pct: number | null;
    late_pct: number | null;
  };
  weekly_trend: Array<{
    week: string;
    present: number;
    late: number;
    absent: number;
    excused: number;
    injured: number;
  }>;
  top_absentees: Array<{
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    primary_position: string | null;
    absent: number;
    late: number;
    total: number;
    attendance_pct: number | null;
  }>;
  ranking: Array<{
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    primary_position: string | null;
    present: number;
    late: number;
    absent: number;
    total: number;
    attendance_pct: number | null;
    current_streak_absent: number;
  }>;
  by_position: Array<{
    position: string;
    present: number;
    late: number;
    absent: number;
    total: number;
    attendance_pct: number | null;
  }>;
  consecutive_absences: Array<{
    player_id: string;
    player_name: string;
    jersey_number: number | null;
    streak: number;
    since: string;
  }>;
};

export const getTeamAttendanceDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fromDate?: string; toDate?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<TeamAttendanceDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["attendance.view", "attendance.manage"]);

    const toDate = data.toDate ?? new Date().toISOString().slice(0, 10);
    const from = new Date();
    from.setUTCDate(from.getUTCDate() - 90);
    const fromDate = data.fromDate ?? from.toISOString().slice(0, 10);

    const [playersRes, recordsRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .is("deleted_at", null),
      supabase
        .from("attendance_records")
        .select(
          "player_id,status,session:attendance_sessions!inner(session_date,session_type,deleted_at)",
        )
        .is("session.deleted_at", null)
        .gte("session.session_date", fromDate)
        .lte("session.session_date", toDate),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (recordsRes.error) throw new Error(recordsRes.error.message);

    type Player = {
      id: string;
      full_name: string | null;
      first_name: string;
      last_name: string;
      jersey_number: number | null;
      primary_position: string | null;
    };
    type Rec = {
      player_id: string;
      status: "present" | "late" | "absent" | "excused" | "injured";
      session: { session_date: string; session_type: string };
    };

    const players = (playersRes.data ?? []) as Player[];
    const records = (recordsRes.data ?? []) as unknown as Rec[];

    const totals = { records: 0, present: 0, late: 0, absent: 0, excused: 0, injured: 0 };
    const weekMap = new Map<
      string,
      { present: number; late: number; absent: number; excused: number; injured: number }
    >();
    const perPlayer = new Map<
      string,
      {
        present: number;
        late: number;
        absent: number;
        excused: number;
        injured: number;
        total: number;
        dates: Array<{ date: string; status: Rec["status"] }>;
      }
    >();
    const posMap = new Map<
      string,
      { present: number; late: number; absent: number; total: number }
    >();
    const playerPos = new Map<string, Player>();
    for (const p of players) playerPos.set(p.id, p);

    function weekKey(dateStr: string): string {
      // ISO week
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

    for (const r of records) {
      totals.records += 1;
      totals[r.status] += 1;
      const wk = weekKey(r.session.session_date);
      const w = weekMap.get(wk) ?? { present: 0, late: 0, absent: 0, excused: 0, injured: 0 };
      w[r.status] += 1;
      weekMap.set(wk, w);

      const pp = perPlayer.get(r.player_id) ?? {
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        injured: 0,
        total: 0,
        dates: [],
      };
      pp[r.status] += 1;
      pp.total += 1;
      pp.dates.push({ date: r.session.session_date, status: r.status });
      perPlayer.set(r.player_id, pp);

      const p = playerPos.get(r.player_id);
      if (p) {
        const posKey = p.primary_position ?? "unassigned";
        const pos = posMap.get(posKey) ?? { present: 0, late: 0, absent: 0, total: 0 };
        pos.total += 1;
        if (r.status === "present") pos.present += 1;
        else if (r.status === "late") pos.late += 1;
        else if (r.status === "absent") pos.absent += 1;
        posMap.set(posKey, pos);
      }
    }

    const pct = (num: number, den: number) =>
      den > 0 ? Math.round((num / den) * 10000) / 100 : null;
    const presentish = totals.present + totals.late;

    const weekly_trend = Array.from(weekMap.entries())
      .map(([week, v]) => ({ week, ...v }))
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-12);

    const ranking = players.map((p) => {
      const pp = perPlayer.get(p.id) ?? {
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        injured: 0,
        total: 0,
        dates: [],
      };
      const sorted = [...pp.dates].sort((a, b) => (a.date < b.date ? 1 : -1));
      let streak = 0;
      for (const d of sorted) {
        if (d.status === "absent") streak += 1;
        else break;
      }
      return {
        player_id: p.id,
        player_name: p.full_name || `${p.first_name} ${p.last_name}`.trim(),
        jersey_number: p.jersey_number,
        primary_position: p.primary_position,
        present: pp.present,
        late: pp.late,
        absent: pp.absent,
        total: pp.total,
        attendance_pct: pct(pp.present + pp.late, pp.total),
        current_streak_absent: streak,
      };
    });

    const top_absentees = [...ranking]
      .filter((r) => r.total > 0)
      .sort((a, b) => b.absent - a.absent || (a.attendance_pct ?? 100) - (b.attendance_pct ?? 100))
      .slice(0, 10);

    const consecutive_absences = ranking
      .filter((r) => r.current_streak_absent >= 2)
      .map((r) => {
        const pp = perPlayer.get(r.player_id)!;
        const sorted = [...pp.dates].sort((a, b) => (a.date < b.date ? 1 : -1));
        const first = sorted.slice(0, r.current_streak_absent).at(-1)?.date ?? sorted[0].date;
        return {
          player_id: r.player_id,
          player_name: r.player_name,
          jersey_number: r.jersey_number,
          streak: r.current_streak_absent,
          since: first,
        };
      })
      .sort((a, b) => b.streak - a.streak);

    const by_position = Array.from(posMap.entries())
      .map(([position, v]) => ({
        position,
        present: v.present,
        late: v.late,
        absent: v.absent,
        total: v.total,
        attendance_pct: pct(v.present + v.late, v.total),
      }))
      .sort((a, b) => a.position.localeCompare(b.position));

    return {
      from_date: fromDate,
      to_date: toDate,
      totals: {
        ...totals,
        attendance_pct: pct(presentish, totals.records),
        absence_pct: pct(totals.absent, totals.records),
        late_pct: pct(totals.late, totals.records),
      },
      weekly_trend,
      top_absentees,
      ranking: ranking.sort((a, b) => (b.attendance_pct ?? 0) - (a.attendance_pct ?? 0)),
      by_position,
      consecutive_absences,
    };
  });

/* -------------------- Team Injury Dashboard -------------------- */

export type TeamInjuryDashboard = {
  from_date: string;
  to_date: string;
  active_count: number;
  overdue_count: number;
  total_days_lost: number;
  severity_distribution: Array<{ severity: string; count: number }>;
  monthly_trend: Array<{ month: string; new_injuries: number }>;
  upcoming_returns: Array<{
    injury_id: string;
    player_id: string;
    player_name: string;
    expected_return_date: string;
    days_until: number;
    injury_type: string;
    severity: string;
  }>;
  overdue: Array<{
    injury_id: string;
    player_id: string;
    player_name: string;
    expected_return_date: string;
    days_overdue: number;
    injury_type: string;
    severity: string;
    status: string;
  }>;
  incidence_by_position: Array<{
    position: string;
    injuries: number;
    participations: number;
    incidence_per_100: number | null;
  }>;
};

export const getTeamInjuryDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { fromDate?: string; toDate?: string } | undefined) => input ?? {})
  .handler(async ({ data, context }): Promise<TeamInjuryDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["injuries.view", "injuries.manage"]);

    const toDate = data.toDate ?? new Date().toISOString().slice(0, 10);
    const fromD = new Date();
    fromD.setUTCDate(fromD.getUTCDate() - 365);
    const fromDate = data.fromDate ?? fromD.toISOString().slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);

    const [playersRes, injuriesRes, recordsRes] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,primary_position")
        .is("deleted_at", null),
      supabase
        .from("injuries")
        .select(
          "id,player_id,injury_type,severity,status,injured_on,expected_return_date,actual_return_date",
        )
        .is("deleted_at", null)
        .gte("injured_on", fromDate)
        .lte("injured_on", toDate),
      supabase
        .from("attendance_records")
        .select("player_id,session:attendance_sessions!inner(session_date,deleted_at)")
        .is("session.deleted_at", null)
        .in("status", ["present", "late"])
        .gte("session.session_date", fromDate)
        .lte("session.session_date", toDate),
    ]);
    if (playersRes.error) throw new Error(playersRes.error.message);
    if (injuriesRes.error) throw new Error(injuriesRes.error.message);
    if (recordsRes.error) throw new Error(recordsRes.error.message);

    type Player = {
      id: string;
      full_name: string | null;
      first_name: string;
      last_name: string;
      primary_position: string | null;
    };
    type Injury = {
      id: string;
      player_id: string;
      injury_type: string;
      severity: string;
      status: string;
      injured_on: string;
      expected_return_date: string | null;
      actual_return_date: string | null;
    };
    type Rec = { player_id: string; session: { session_date: string } };

    const players = (playersRes.data ?? []) as Player[];
    const injuries = (injuriesRes.data ?? []) as Injury[];
    const records = (recordsRes.data ?? []) as unknown as Rec[];
    const playerMap = new Map<string, Player>();
    for (const p of players) playerMap.set(p.id, p);

    let active_count = 0;
    let total_days_lost = 0;
    const sevMap = new Map<string, number>();
    const monthMap = new Map<string, number>();
    const upcoming_returns: TeamInjuryDashboard["upcoming_returns"] = [];
    const overdue: TeamInjuryDashboard["overdue"] = [];

    const dayMs = 86400000;
    const nowMs = Date.parse(today + "T00:00:00Z");

    // Position participations from attendance
    const posParticipations = new Map<string, number>();
    for (const r of records) {
      const p = playerMap.get(r.player_id);
      const pos = p?.primary_position ?? "unassigned";
      posParticipations.set(pos, (posParticipations.get(pos) ?? 0) + 1);
    }

    // Position injury counts
    const posInjuries = new Map<string, number>();

    for (const i of injuries) {
      sevMap.set(i.severity, (sevMap.get(i.severity) ?? 0) + 1);
      const monthKey = i.injured_on.slice(0, 7);
      monthMap.set(monthKey, (monthMap.get(monthKey) ?? 0) + 1);

      const p = playerMap.get(i.player_id);
      const pos = p?.primary_position ?? "unassigned";
      posInjuries.set(pos, (posInjuries.get(pos) ?? 0) + 1);

      const open = i.status === "active" || i.status === "recovering";
      if (open) active_count += 1;

      // Days lost: min(actual_return, today) - injured_on
      const start = Date.parse(i.injured_on + "T00:00:00Z");
      const endStr = i.actual_return_date ?? today;
      const end = Date.parse(endStr + "T00:00:00Z");
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        total_days_lost += Math.round((end - start) / dayMs);
      }

      if (open && i.expected_return_date) {
        const expTs = Date.parse(i.expected_return_date + "T00:00:00Z");
        const diffDays = Math.round((expTs - nowMs) / dayMs);
        const player_name = p ? p.full_name || `${p.first_name} ${p.last_name}`.trim() : "Unknown";
        if (i.expected_return_date < today) {
          overdue.push({
            injury_id: i.id,
            player_id: i.player_id,
            player_name,
            expected_return_date: i.expected_return_date,
            days_overdue: -diffDays,
            injury_type: i.injury_type,
            severity: i.severity,
            status: i.status,
          });
        } else if (diffDays <= 30) {
          upcoming_returns.push({
            injury_id: i.id,
            player_id: i.player_id,
            player_name,
            expected_return_date: i.expected_return_date,
            days_until: diffDays,
            injury_type: i.injury_type,
            severity: i.severity,
          });
        }
      }
    }

    const severity_distribution = Array.from(sevMap.entries())
      .map(([severity, count]) => ({ severity, count }))
      .sort((a, b) => b.count - a.count);

    const monthly_trend = Array.from(monthMap.entries())
      .map(([month, new_injuries]) => ({ month, new_injuries }))
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);

    const positions = new Set<string>([...posInjuries.keys(), ...posParticipations.keys()]);
    const incidence_by_position = Array.from(positions)
      .map((position) => {
        const injuriesN = posInjuries.get(position) ?? 0;
        const participations = posParticipations.get(position) ?? 0;
        const incidence =
          participations > 0 ? Math.round((injuriesN / participations) * 100 * 100) / 100 : null;
        return { position, injuries: injuriesN, participations, incidence_per_100: incidence };
      })
      .sort((a, b) => (b.incidence_per_100 ?? -1) - (a.incidence_per_100 ?? -1));

    upcoming_returns.sort((a, b) => a.days_until - b.days_until);
    overdue.sort((a, b) => b.days_overdue - a.days_overdue);

    return {
      from_date: fromDate,
      to_date: toDate,
      active_count,
      overdue_count: overdue.length,
      total_days_lost,
      severity_distribution,
      monthly_trend,
      upcoming_returns,
      overdue,
      incidence_by_position,
    };
  });
