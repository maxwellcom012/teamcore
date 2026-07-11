import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAnyPermission } from "@/lib/require-permission";
import {
  type AvailabilityAssessment,
  type AvailabilityCategory,
  type RiskIndicator,
  type SquadInsight,
  assessAvailability,
  buildSquadInsights,
  computeAcwr,
  computeLoadFromDaily,
  isoDaysAgo,
} from "@/lib/intelligence.shared";

/* -------------------- Types -------------------- */

export type PlayerIntelligence = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  availability: {
    category: AvailabilityCategory;
    status: string | null;
    score: number;
    source: string | null;
    primary_reason: string;
    since: string | null;
  };
  training_load: {
    acute: number;
    chronic: number;
    acwr: number | null;
    monotony: number | null;
    strain: number | null;
    risk_level: "low" | "moderate" | "high";
  };
  wellness: {
    avg7: number | null;
    red_flags_7d: number;
    trend: "improving" | "stable" | "declining" | null;
  };
  injury: {
    active_injury: {
      id: string;
      injury_type: string;
      severity: string;
      injured_on: string;
      expected_return_date: string | null;
    } | null;
    recovering_injury: {
      id: string;
      injury_type: string;
      severity: string;
      injured_on: string;
      expected_return_date: string | null;
    } | null;
    injury_history_count: number;
  };
  corrective: {
    active_assignments: number;
    completion_pct: number;
    adherence_pct: number;
    compliance_risk: "low" | "moderate" | "high" | null;
  };
  rtp: {
    readiness_score: number | null;
    readiness_level: "not_ready" | "monitor" | "ready" | null;
  };
  risk_indicators: RiskIndicator[];
};

export type PlayerTimelineEvent = {
  at: string; // ISO date or datetime
  type:
    | "injury_opened"
    | "injury_closed"
    | "corrective_started"
    | "corrective_completed"
    | "wellness_red_flag"
    | "rtp_status"
    | "load_spike";
  title: string;
  detail?: string;
  severity?: "low" | "moderate" | "high" | null;
  ref_id?: string;
};

export type SquadAvailabilityRow = {
  player_id: string;
  player_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  category: AvailabilityCategory;
  score: number;
  primary_reason: string;
  indicators: RiskIndicator[];
};

export type SquadAvailabilityDashboard = {
  totals: Record<AvailabilityCategory, number>;
  rows: SquadAvailabilityRow[];
};

export type SquadIntelligence = {
  generated_at: string;
  totals: {
    players: number;
    available: number;
    monitor: number;
    limited: number;
    unavailable: number;
  };
  readiness: {
    squad_readiness_score: number;
    availability_rate: number;
  };
  load: {
    avg_acwr: number | null;
    high_acwr_players: number;
    avg_monotony: number | null;
    high_monotony_players: number;
    spike_players: number;
    top_load_risks: Array<{
      player_id: string;
      player_name: string;
      acwr: number | null;
      monotony: number | null;
    }>;
  };
  wellness: {
    red_flag_players_7d: number;
    avg_red_flag_days: number;
    top_wellness_concerns: Array<{
      player_id: string;
      player_name: string;
      red_flag_days: number;
    }>;
  };
  injuries: {
    active_players: number;
    recovering_players: number;
    by_severity: Record<string, number>;
    concentrated_positions: Array<{ position: string | null; count: number }>;
  };
  corrective: {
    players_with_active_assignments: number;
    avg_completion_pct: number;
    low_compliance_players: number;
    top_low_compliance: Array<{
      player_id: string;
      player_name: string;
      completion_pct: number;
      active: number;
    }>;
  };
  availability: {
    top_concerns: Array<{
      player_id: string;
      player_name: string;
      category: AvailabilityCategory;
      score: number;
      primary_reason: string;
    }>;
  };
  insights: SquadInsight[];
};

/* -------------------- Small helpers -------------------- */

async function loadWellnessThresholds(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
): Promise<{ green: number; amber: number }> {
  const { data } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", "wellness_scoring")
    .maybeSingle();
  const cfg = (data?.value ?? {}) as { thresholds?: { green?: number; amber?: number } };
  return {
    green: Number(cfg.thresholds?.green ?? 75),
    amber: Number(cfg.thresholds?.amber ?? 50),
  };
}

/* ============================================================
 * getPlayerIntelligence(playerId)
 * ============================================================ */

export const getPlayerIntelligence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<PlayerIntelligence> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const playerId = data.playerId;
    const seven = isoDaysAgo(6);
    const fourteen = isoDaysAgo(13);
    const twentyEight = isoDaysAgo(27);

    const [
      playerRes,
      availRes,
      injuryRes,
      injuryCountRes,
      assignmentsRes,
      wellnessRes,
      thresholds,
      srpeRes,
    ] = await Promise.all([
      supabase
        .from("players")
        .select("id,full_name,first_name,last_name,jersey_number,primary_position")
        .eq("id", playerId)
        .is("deleted_at", null)
        .maybeSingle(),
      supabase
        .from("player_availability")
        .select("state,source,effective_from")
        .eq("player_id", playerId)
        .is("effective_to", null)
        .is("deleted_at", null)
        .order("effective_from", { ascending: false })
        .limit(1),
      supabase
        .from("injuries")
        .select("id,injury_type,severity,status,injured_on,expected_return_date")
        .eq("player_id", playerId)
        .is("deleted_at", null)
        .in("status", ["active", "recovering"]),
      supabase
        .from("injuries")
        .select("id", { count: "exact", head: true })
        .eq("player_id", playerId)
        .is("deleted_at", null),
      supabase
        .from("corrective_assignments")
        .select("id,status,completion_pct")
        .eq("player_id", playerId)
        .is("deleted_at", null)
        .gte("start_date", isoDaysAgo(90)),
      supabase
        .from("wellness_submissions")
        .select("submission_date,score")
        .eq("player_id", playerId)
        .gte("submission_date", fourteen),
      loadWellnessThresholds(supabase),
      supabase
        .from("srpe_submissions")
        .select("session_date,session_load")
        .eq("player_id", playerId)
        .gte("session_date", twentyEight),
    ]);

    if (playerRes.error) throw new Error(playerRes.error.message);
    if (!playerRes.data) throw new Error("Player not found");

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const player = playerRes.data as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const avail = (availRes.data as any[])?.[0] ?? null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const openInjuries = ((injuryRes.data ?? []) as any[]) as Array<{
      id: string;
      injury_type: string;
      severity: string;
      status: "active" | "recovering";
      injured_on: string;
      expected_return_date: string | null;
    }>;
    const injuryHistoryCount = injuryCountRes.count ?? 0;

    // ── Wellness ────────────────────────────────────────────────
    const wellnessRows = ((wellnessRes.data ?? []) as Array<{
      submission_date: string;
      score: number | null;
    }>).filter((r) => r.score !== null);
    let sum7 = 0, n7 = 0, sumPrev7 = 0, nPrev7 = 0, redFlags7 = 0;
    for (const w of wellnessRows) {
      const s = Number(w.score);
      if (w.submission_date >= seven) {
        sum7 += s;
        n7 += 1;
        if (s < thresholds.amber) redFlags7 += 1;
      } else {
        sumPrev7 += s;
        nPrev7 += 1;
      }
    }
    const avg7 = n7 > 0 ? Math.round((sum7 / n7) * 100) / 100 : null;
    const prev7 = nPrev7 > 0 ? Math.round((sumPrev7 / nPrev7) * 100) / 100 : null;
    let trend: PlayerIntelligence["wellness"]["trend"] = null;
    if (avg7 !== null && prev7 !== null) {
      const d = avg7 - prev7;
      trend = d > 3 ? "improving" : d < -3 ? "declining" : "stable";
    }

    // ── Training load ───────────────────────────────────────────
    const dailyByDate = new Map<string, number>();
    for (const r of (srpeRes.data ?? []) as Array<{
      session_date: string;
      session_load: number | string | null;
    }>) {
      const key = r.session_date;
      dailyByDate.set(key, (dailyByDate.get(key) ?? 0) + Number(r.session_load ?? 0));
    }
    const load = computeLoadFromDaily(dailyByDate);

    // ── Corrective (lightweight — uses assignment aggregates only) ─
    const assignments = ((assignmentsRes.data ?? []) as Array<{
      id: string;
      status: "pending" | "in_progress" | "completed" | "cancelled";
      completion_pct: number | string | null;
    }>).map((a) => ({ ...a, completion_pct: Number(a.completion_pct ?? 0) }));
    const activeAssignments = assignments.filter(
      (a) => a.status === "pending" || a.status === "in_progress",
    );
    const completionAvg =
      assignments.length > 0
        ? Math.round(
            (assignments.reduce((s, a) => s + a.completion_pct, 0) / assignments.length) * 100,
          ) / 100
        : 0;

    // Corrective compliance risk (lightweight version of ComplianceRisk).
    // We use overall_completion + overdue count from assignments only.
    // Adherence is approximated as completion% here (progress-level data not fetched).
    const complianceScore =
      Math.round(
        0.6 * (100 - Math.max(0, Math.min(100, completionAvg))) +
          0.4 * Math.min(activeAssignments.length * 20, 100),
      );
    const correctiveRisk: "low" | "moderate" | "high" | null =
      assignments.length === 0
        ? null
        : complianceScore < 30
          ? "low"
          : complianceScore < 60
            ? "moderate"
            : "high";

    // ── RTP: derive readiness score without fanning out ───────────
    // Use the same weights as getRtpReadiness but with the data we already have.
    const injury_component = openInjuries.length > 0
      ? (openInjuries[0].expected_return_date
          ? Math.max(
              0,
              Math.min(
                50,
                50 -
                  Math.max(
                    0,
                    Math.round(
                      (Date.parse(openInjuries[0].expected_return_date + "T00:00:00Z") -
                        Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z")) /
                        86400000,
                    ),
                  ),
              ),
            )
          : openInjuries[0].status === "recovering"
            ? 30
            : 0)
      : 100;
    const wellness_component = Math.max(
      0,
      Math.min(100, (avg7 ?? 60) - redFlags7 * 10),
    );
    let load_component = 100;
    if (load.acwr !== null) {
      if (load.acwr < 0.8 || load.acwr > 1.5) load_component -= 40;
      else if (load.acwr > 1.3) load_component -= 20;
    }
    if (load.monotony !== null && load.monotony >= 2) load_component -= 20;
    load_component = Math.max(0, Math.min(100, load_component));
    const corrective_component = Math.round(completionAvg);
    const readinessOverall = Math.round(
      0.35 * injury_component +
        0.25 * wellness_component +
        0.2 * load_component +
        0.2 * corrective_component,
    );
    const readinessLevel: PlayerIntelligence["rtp"]["readiness_level"] = openInjuries.length > 0
      ? (readinessOverall < 40 ? "not_ready" : "monitor")
      : (readinessOverall < 40 ? "not_ready" : readinessOverall < 70 ? "monitor" : "ready");

    // ── Availability assessment ─────────────────────────────────
    const assessment: AvailabilityAssessment = assessAvailability({
      current_state: avail?.state ?? null,
      injuries: openInjuries.map((i) => ({ status: i.status, severity: i.severity })),
      corrective_risk: correctiveRisk,
      acwr: load.acwr,
      monotony: load.monotony,
      wellness_red_flags_7d: redFlags7,
    });

    const activeInjury = openInjuries.find((i) => i.status === "active") ?? null;
    const recoveringInjury = openInjuries.find((i) => i.status === "recovering") ?? null;

    return {
      player_id: player.id,
      player_name: player.full_name || `${player.first_name} ${player.last_name}`.trim(),
      jersey_number: player.jersey_number,
      primary_position: player.primary_position,
      availability: {
        category: assessment.category,
        status: avail?.state ?? null,
        score: assessment.score,
        source: avail?.source ?? null,
        primary_reason: assessment.primary_reason,
        since: avail?.effective_from ?? null,
      },
      training_load: {
        acute: load.acute,
        chronic: load.chronic,
        acwr: load.acwr,
        monotony: load.monotony,
        strain: load.strain,
        risk_level: load.risk_level,
      },
      wellness: {
        avg7,
        red_flags_7d: redFlags7,
        trend,
      },
      injury: {
        active_injury: activeInjury
          ? {
              id: activeInjury.id,
              injury_type: activeInjury.injury_type,
              severity: activeInjury.severity,
              injured_on: activeInjury.injured_on,
              expected_return_date: activeInjury.expected_return_date,
            }
          : null,
        recovering_injury: recoveringInjury
          ? {
              id: recoveringInjury.id,
              injury_type: recoveringInjury.injury_type,
              severity: recoveringInjury.severity,
              injured_on: recoveringInjury.injured_on,
              expected_return_date: recoveringInjury.expected_return_date,
            }
          : null,
        injury_history_count: injuryHistoryCount,
      },
      corrective: {
        active_assignments: activeAssignments.length,
        completion_pct: completionAvg,
        adherence_pct: completionAvg, // approximation from assignment aggregates only
        compliance_risk: correctiveRisk,
      },
      rtp: {
        readiness_score: readinessOverall,
        readiness_level: readinessLevel,
      },
      risk_indicators: assessment.indicators,
    };
  });

/* ============================================================
 * getPlayerTimeline(playerId, limit?)
 * ============================================================ */

export const getPlayerTimeline = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; limit?: number } | undefined) => input ?? { playerId: "" })
  .handler(async ({ data, context }): Promise<PlayerTimelineEvent[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);
    const playerId = data.playerId;
    const limit = data.limit ?? 100;
    if (!playerId) return [];

    const [injuryRes, assignmentsRes, wellnessRes, thresholds, srpeRes] = await Promise.all([
      supabase
        .from("injuries")
        .select("id,injury_type,severity,status,injured_on,actual_return_date")
        .eq("player_id", playerId)
        .is("deleted_at", null)
        .order("injured_on", { ascending: false })
        .limit(50),
      supabase
        .from("corrective_assignments")
        .select(
          "id,status,start_date,updated_at,completion_pct,program:corrective_programs(name)",
        )
        .eq("player_id", playerId)
        .is("deleted_at", null)
        .order("start_date", { ascending: false })
        .limit(50),
      supabase
        .from("wellness_submissions")
        .select("submission_date,score")
        .eq("player_id", playerId)
        .gte("submission_date", isoDaysAgo(60)),
      loadWellnessThresholds(supabase),
      supabase
        .from("srpe_submissions")
        .select("session_date,session_load")
        .eq("player_id", playerId)
        .gte("session_date", isoDaysAgo(60)),
    ]);

    const events: PlayerTimelineEvent[] = [];

    for (const i of ((injuryRes.data ?? []) as Array<{
      id: string;
      injury_type: string;
      severity: string;
      status: string;
      injured_on: string;
      actual_return_date: string | null;
    }>)) {
      events.push({
        at: i.injured_on,
        type: "injury_opened",
        title: `Injury: ${i.injury_type}`,
        detail: `Severity ${i.severity}`,
        severity: i.severity === "severe" || i.severity === "season_ending" ? "high" : "moderate",
        ref_id: i.id,
      });
      if (i.actual_return_date) {
        events.push({
          at: i.actual_return_date,
          type: "injury_closed",
          title: `Recovered: ${i.injury_type}`,
          severity: "low",
          ref_id: i.id,
        });
      }
    }

    for (const a of ((assignmentsRes.data ?? []) as Array<{
      id: string;
      status: string;
      start_date: string;
      updated_at: string;
      completion_pct: number | string | null;
      program: { name: string } | null;
    }>)) {
      const programName = a.program?.name ?? "Corrective program";
      events.push({
        at: a.start_date,
        type: "corrective_started",
        title: `Started ${programName}`,
        severity: "low",
        ref_id: a.id,
      });
      if (a.status === "completed") {
        events.push({
          at: a.updated_at.slice(0, 10),
          type: "corrective_completed",
          title: `Completed ${programName}`,
          detail: `${Number(a.completion_pct ?? 0)}%`,
          severity: "low",
          ref_id: a.id,
        });
      }
    }

    // Wellness red-flag days
    for (const w of ((wellnessRes.data ?? []) as Array<{
      submission_date: string;
      score: number | null;
    }>)) {
      if (w.score !== null && Number(w.score) < thresholds.amber) {
        events.push({
          at: w.submission_date,
          type: "wellness_red_flag",
          title: "Wellness red flag",
          detail: `Score ${w.score}`,
          severity: "moderate",
        });
      }
    }

    // Training-load spikes: acute (trailing 7d) > chronic (trailing 28d) * 1.5
    const daily = new Map<string, number>();
    for (const r of ((srpeRes.data ?? []) as Array<{
      session_date: string;
      session_load: number | string | null;
    }>)) {
      daily.set(r.session_date, (daily.get(r.session_date) ?? 0) + Number(r.session_load ?? 0));
    }
    const dates = Array.from(daily.keys()).sort();
    for (const d of dates) {
      const dayTs = Date.parse(d + "T00:00:00Z");
      let acute = 0;
      let chronic = 0;
      for (const [dd, ll] of daily) {
        const t = Date.parse(dd + "T00:00:00Z");
        const diff = Math.round((dayTs - t) / 86400000);
        if (diff < 0) continue;
        if (diff <= 6) acute += ll;
        if (diff <= 27) chronic += ll;
      }
      const acwr = computeAcwr(acute, chronic);
      if (chronic > 0 && acute > chronic * 1.5) {
        events.push({
          at: d,
          type: "load_spike",
          title: "Training load spike",
          detail: acwr !== null ? `ACWR ${acwr}` : `Acute ${Math.round(acute)}`,
          severity: "moderate",
        });
      }
    }

    events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return events.slice(0, limit);
  });

/* ============================================================
 * getSquadAvailabilityDashboard() — batched, no N+1
 * 6 aggregate queries independent of player count.
 * ============================================================ */

export const getSquadAvailabilityDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SquadAvailabilityDashboard> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "availability.view",
      "availability.manage",
    ]);

    const cutoff7 = isoDaysAgo(6);
    const cutoff28 = isoDaysAgo(27);

    const [playersRes, availRes, injuriesRes, assignmentsRes, wellnessRes, srpeRes, thresholds] =
      await Promise.all([
        supabase
          .from("players")
          .select("id,full_name,first_name,last_name,jersey_number,primary_position")
          .is("deleted_at", null),
        supabase
          .from("player_availability")
          .select("player_id,state,source,effective_from")
          .is("effective_to", null)
          .is("deleted_at", null)
          .order("effective_from", { ascending: false }),
        supabase
          .from("injuries")
          .select("player_id,status,severity")
          .is("deleted_at", null)
          .in("status", ["active", "recovering"]),
        supabase
          .from("corrective_assignments")
          .select("player_id,status,completion_pct")
          .is("deleted_at", null)
          .gte("start_date", isoDaysAgo(90)),
        supabase
          .from("wellness_submissions")
          .select("player_id,submission_date,score")
          .gte("submission_date", cutoff7),
        supabase
          .from("srpe_submissions")
          .select("player_id,session_date,session_load")
          .gte("session_date", cutoff28),
        loadWellnessThresholds(supabase),
      ]);

    if (playersRes.error) throw new Error(playersRes.error.message);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const players = ((playersRes.data ?? []) as any[]).map((p) => ({
      id: p.id as string,
      name: (p.full_name as string | null) || `${p.first_name} ${p.last_name}`.trim(),
      jersey: p.jersey_number as number | null,
      position: p.primary_position as string | null,
    }));

    // Latest availability per player (rows already sorted desc by effective_from)
    const availByPlayer = new Map<
      string,
      { state: string; source: string; effective_from: string }
    >();
    for (const r of ((availRes.data ?? []) as Array<{
      player_id: string;
      state: string;
      source: string;
      effective_from: string;
    }>)) {
      if (!availByPlayer.has(r.player_id)) availByPlayer.set(r.player_id, r);
    }

    // Injuries grouped
    const injuriesByPlayer = new Map<
      string,
      Array<{ status: "active" | "recovering"; severity: string }>
    >();
    for (const r of ((injuriesRes.data ?? []) as Array<{
      player_id: string;
      status: "active" | "recovering";
      severity: string;
    }>)) {
      const list = injuriesByPlayer.get(r.player_id) ?? [];
      list.push({ status: r.status, severity: r.severity });
      injuriesByPlayer.set(r.player_id, list);
    }

    // Corrective aggregates grouped
    type CAgg = { active: number; sumCompletion: number; count: number };
    const correctiveByPlayer = new Map<string, CAgg>();
    for (const r of ((assignmentsRes.data ?? []) as Array<{
      player_id: string;
      status: string;
      completion_pct: number | string | null;
    }>)) {
      const cur = correctiveByPlayer.get(r.player_id) ?? { active: 0, sumCompletion: 0, count: 0 };
      cur.sumCompletion += Number(r.completion_pct ?? 0);
      cur.count += 1;
      if (r.status === "pending" || r.status === "in_progress") cur.active += 1;
      correctiveByPlayer.set(r.player_id, cur);
    }

    // Wellness red-flag day counts (7d)
    const redFlagsByPlayer = new Map<string, number>();
    for (const r of ((wellnessRes.data ?? []) as Array<{
      player_id: string;
      submission_date: string;
      score: number | null;
    }>)) {
      if (r.score === null) continue;
      if (Number(r.score) < thresholds.amber) {
        redFlagsByPlayer.set(r.player_id, (redFlagsByPlayer.get(r.player_id) ?? 0) + 1);
      }
    }

    // Load: build per-player daily map, compute acute/chronic/monotony
    const dailyByPlayer = new Map<string, Map<string, number>>();
    for (const r of ((srpeRes.data ?? []) as Array<{
      player_id: string;
      session_date: string;
      session_load: number | string | null;
    }>)) {
      const m = dailyByPlayer.get(r.player_id) ?? new Map<string, number>();
      m.set(r.session_date, (m.get(r.session_date) ?? 0) + Number(r.session_load ?? 0));
      dailyByPlayer.set(r.player_id, m);
    }

    const rows: SquadAvailabilityRow[] = players.map((p) => {
      const daily = dailyByPlayer.get(p.id) ?? new Map<string, number>();
      const load = computeLoadFromDaily(daily);
      const cagg = correctiveByPlayer.get(p.id) ?? { active: 0, sumCompletion: 0, count: 0 };
      const completionAvg =
        cagg.count > 0 ? Math.round((cagg.sumCompletion / cagg.count) * 100) / 100 : 0;
      const complianceScore =
        Math.round(
          0.6 * (100 - Math.max(0, Math.min(100, completionAvg))) +
            0.4 * Math.min(cagg.active * 20, 100),
        );
      const correctiveRisk: "low" | "moderate" | "high" | null =
        cagg.count === 0
          ? null
          : complianceScore < 30
            ? "low"
            : complianceScore < 60
              ? "moderate"
              : "high";

      const assessment = assessAvailability({
        current_state: availByPlayer.get(p.id)?.state ?? null,
        injuries: injuriesByPlayer.get(p.id) ?? [],
        corrective_risk: correctiveRisk,
        acwr: load.acwr,
        monotony: load.monotony,
        wellness_red_flags_7d: redFlagsByPlayer.get(p.id) ?? 0,
      });

      return {
        player_id: p.id,
        player_name: p.name,
        jersey_number: p.jersey,
        primary_position: p.position,
        category: assessment.category,
        score: assessment.score,
        primary_reason: assessment.primary_reason,
        indicators: assessment.indicators,
      };
    });

    const totals: SquadAvailabilityDashboard["totals"] = {
      available: 0,
      monitor: 0,
      limited: 0,
      unavailable: 0,
    };
    for (const r of rows) totals[r.category] += 1;

    rows.sort((a, b) => {
      const order: Record<AvailabilityCategory, number> = {
        unavailable: 0,
        limited: 1,
        monitor: 2,
        available: 3,
      };
      if (order[a.category] !== order[b.category]) return order[a.category] - order[b.category];
      return a.score - b.score;
    });

    return { totals, rows };
  });
