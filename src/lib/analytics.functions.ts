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
      daily.push({ date: day, score: byDate.has(day) ? byDate.get(day) ?? null : null });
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
      .map(([week, b]) => ({ week, avg_score: b.n > 0 ? Math.round((b.sum / b.n) * 100) / 100 : null }))
      .sort((a, b) => a.week.localeCompare(b.week))
      .slice(-12);

    // avg7, prev7, avg28
    const cutoff7 = isoDaysAgo(7);
    const cutoff14 = isoDaysAgo(14);
    const cutoff28 = isoDaysAgo(28);
    let sum7 = 0, n7 = 0, sumPrev7 = 0, nPrev7 = 0, sum28 = 0, n28 = 0;
    let green = 0, amber = 0, red = 0;
    for (const s of subs) {
      if (s.score === null) continue;
      const score = Number(s.score);
      if (s.submission_date >= cutoff28) {
        sum28 += score; n28 += 1;
        const b = bandOf(score, thresholds);
        if (b === "green") green++;
        else if (b === "amber") amber++;
        else if (b === "red") red++;
      }
      if (s.submission_date >= cutoff7) {
        sum7 += score; n7 += 1;
      } else if (s.submission_date >= cutoff14) {
        sumPrev7 += score; nPrev7 += 1;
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
          ? Math.round((window.reduce((a, p) => a + Number(p.score), 0) / window.length) * 100) / 100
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
      .select(
        "id,status,session:attendance_sessions!inner(session_date,session_type,deleted_at)",
      )
      .eq("player_id", data.playerId)
      .is("session.deleted_at", null)
      .order("marked_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);

    type R = {
      status: "present" | "late" | "absent" | "excused" | "injured";
      session: { session_date: string; session_type: "training" | "match" };
    };
    const list = ((rows ?? []) as unknown as R[]);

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
      const p =
        dayBuckets.get(d) ??
        { date: d, present: 0, late: 0, absent: 0, excused: 0, injured: 0 };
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

    const cfg = (settingRes.data?.value ?? {}) as { thresholds?: { green?: number; amber?: number } };
    const thresholds = {
      green: Number(cfg.thresholds?.green ?? 75),
      amber: Number(cfg.thresholds?.amber ?? 50),
    };

    const subs = (subsRes.data ?? []) as Array<{ submission_date: string; score: number | null }>;
    const byDate = new Map<string, number>();
    let sum = 0, n = 0, redFlagDays = 0;
    for (const s of subs) {
      if (s.score === null) continue;
      const score = Number(s.score);
      byDate.set(s.submission_date, score);
      sum += score; n += 1;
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
