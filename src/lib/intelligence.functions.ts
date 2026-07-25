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
import {
  computeWellnessIntelligence,
  inferWellnessCategoryFromLabel,
  WELLNESS_KEY_TO_CATEGORY,
  type DailyWellness,
  type WellnessCategory,
  type WellnessIntelligence,
} from "@/lib/wellness-intelligence.shared";

export type { WellnessIntelligence } from "@/lib/wellness-intelligence.shared";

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
  /** Phase 3C — Advanced wellness intelligence (advisory). */
  wellness_intelligence: {
    declining_players: number;
    poor_sleep_players: number;
    high_fatigue_players: number;
    high_soreness_players: number;
    high_stress_players: number;
    /** Players contributing to each flag (top affected first), for drill-down. */
    affected: {
      declining: Array<{ player_id: string; player_name: string }>;
      poor_sleep: Array<{ player_id: string; player_name: string }>;
      high_fatigue: Array<{ player_id: string; player_name: string }>;
      high_soreness: Array<{ player_id: string; player_name: string }>;
      high_stress: Array<{ player_id: string; player_name: string }>;
    };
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

/* -------------------- Wellness intelligence helpers -------------------- */

type WellnessQuestionMeta = {
  id: string;
  key: string;
  label: string;
  category: WellnessCategory | null;
};
type WellnessAnswerRow = {
  question_id: string;
  question_key: string | null;
  value: number | string | null;
};
type WellnessSubmissionRow = {
  id: string;
  player_id: string;
  submission_date: string;
  score: number | string | null;
  wellness_answers: WellnessAnswerRow[] | null;
};

/** Load active wellness_questions and resolve each to a category. */
async function loadWellnessQuestionMeta(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
): Promise<WellnessQuestionMeta[]> {
  const { data, error } = await supabase
    .from("wellness_questions")
    .select("id,key,label")
    .eq("is_active", true);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<{ id: string; key: string; label: string }>).map((q) => ({
    id: q.id,
    key: q.key,
    label: q.label,
    category: WELLNESS_KEY_TO_CATEGORY[q.key] ?? inferWellnessCategoryFromLabel(q.label),
  }));
}

/** Build DailyWellness rows from submission+answers rows for a single player. */
function buildDailyWellness(
  submissions: WellnessSubmissionRow[],
  questionMeta: WellnessQuestionMeta[],
): DailyWellness[] {
  const catByQuestionId = new Map<string, WellnessCategory | null>();
  const catByQuestionKey = new Map<string, WellnessCategory | null>();
  for (const q of questionMeta) {
    catByQuestionId.set(q.id, q.category);
    catByQuestionKey.set(q.key, q.category);
  }
  return submissions.map((s) => {
    const values: Partial<Record<WellnessCategory, number | null>> = {};
    for (const a of s.wellness_answers ?? []) {
      const cat =
        catByQuestionId.get(a.question_id) ??
        (a.question_key ? catByQuestionKey.get(a.question_key) : null) ??
        null;
      if (!cat) continue;
      const v = Number(a.value);
      if (Number.isFinite(v)) values[cat] = v;
    }
    return {
      date: s.submission_date,
      score: s.score !== null ? Number(s.score) : null,
      values,
    };
  });
}

/* ============================================================
 * getPlayerWellnessIntelligence(playerId)
 * ============================================================ */

export const getPlayerWellnessIntelligence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string }) => input)
  .handler(async ({ data, context }): Promise<WellnessIntelligence> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const playerId = data.playerId;
    if (!playerId) throw new Error("playerId is required");

    const cutoff14 = isoDaysAgo(13);
    const [subsRes, questionMeta, thresholds] = await Promise.all([
      supabase
        .from("wellness_submissions")
        .select(
          "id,player_id,submission_date,score,wellness_answers(question_id,question_key,value)",
        )
        .eq("player_id", playerId)
        .gte("submission_date", cutoff14)
        .order("submission_date", { ascending: true }),
      loadWellnessQuestionMeta(supabase),
      loadWellnessThresholds(supabase),
    ]);
    if (subsRes.error) throw new Error(subsRes.error.message);

    const daily = buildDailyWellness((subsRes.data ?? []) as WellnessSubmissionRow[], questionMeta);
    return computeWellnessIntelligence(daily, thresholds);
  });

/* ============================================================
 * getPlayerWellnessCompliance(playerId, days)
 * Classifies each of the last N days:
 *   green   — player submitted the survey
 *   red     — no submit but our push was delivered  (had internet, skipped)
 *   yellow  — no submit, no push, but heartbeats seen  (opened another day)
 *   gray    — no submit and no signals (likely offline / phone off)
 *   unknown — player has no push subscription enrolled
 * ============================================================ */

export type WellnessComplianceDay = {
  day: string;
  submitted: boolean;
  heartbeat_count: number;
  push_dispatched: number;
  push_delivered: number;
  classification: "green" | "red" | "yellow" | "gray" | "unknown";
};

export const getPlayerWellnessCompliance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { playerId: string; days?: number }) => ({
    playerId: input.playerId,
    days: Math.min(Math.max(input.days ?? 14, 1), 60),
  }))
  .handler(async ({ data, context }): Promise<WellnessComplianceDay[]> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, ["players.view", "players.manage"]);

    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - (data.days - 1));
    const iso = (d: Date) => d.toISOString().slice(0, 10);

    const { data: rows, error } = await supabase.rpc("get_wellness_compliance", {
      _player_id: data.playerId,
      _from: iso(from),
      _to: iso(to),
    });
    if (error) throw new Error(error.message);
    return ((rows ?? []) as WellnessComplianceDay[]).map((r) => ({
      ...r,
      day: String(r.day).slice(0, 10),
    }));
  });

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
    const openInjuries = (injuryRes.data ?? []) as any[] as Array<{
      id: string;
      injury_type: string;
      severity: string;
      status: "active" | "recovering";
      injured_on: string;
      expected_return_date: string | null;
    }>;
    const injuryHistoryCount = injuryCountRes.count ?? 0;

    // ── Wellness ────────────────────────────────────────────────
    const wellnessRows = (
      (wellnessRes.data ?? []) as Array<{
        submission_date: string;
        score: number | null;
      }>
    ).filter((r) => r.score !== null);
    let sum7 = 0,
      n7 = 0,
      sumPrev7 = 0,
      nPrev7 = 0,
      redFlags7 = 0;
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
    const assignments = (
      (assignmentsRes.data ?? []) as Array<{
        id: string;
        status: "pending" | "in_progress" | "completed" | "cancelled";
        completion_pct: number | string | null;
      }>
    ).map((a) => ({ ...a, completion_pct: Number(a.completion_pct ?? 0) }));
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
    const complianceScore = Math.round(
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
    const injury_component =
      openInjuries.length > 0
        ? openInjuries[0].expected_return_date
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
            : 0
        : 100;
    const wellness_component = Math.max(0, Math.min(100, (avg7 ?? 60) - redFlags7 * 10));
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
    const readinessLevel: PlayerIntelligence["rtp"]["readiness_level"] =
      openInjuries.length > 0
        ? readinessOverall < 40
          ? "not_ready"
          : "monitor"
        : readinessOverall < 40
          ? "not_ready"
          : readinessOverall < 70
            ? "monitor"
            : "ready";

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
  .inputValidator(
    (input: { playerId: string; limit?: number } | undefined) => input ?? { playerId: "" },
  )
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
        .select("id,status,start_date,updated_at,completion_pct,program:corrective_programs(name)")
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

    for (const i of (injuryRes.data ?? []) as Array<{
      id: string;
      injury_type: string;
      severity: string;
      status: string;
      injured_on: string;
      actual_return_date: string | null;
    }>) {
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

    for (const a of (assignmentsRes.data ?? []) as Array<{
      id: string;
      status: string;
      start_date: string;
      updated_at: string;
      completion_pct: number | string | null;
      program: { name: string } | null;
    }>) {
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
    for (const w of (wellnessRes.data ?? []) as Array<{
      submission_date: string;
      score: number | null;
    }>) {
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
    for (const r of (srpeRes.data ?? []) as Array<{
      session_date: string;
      session_load: number | string | null;
    }>) {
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

/** Aggregated per-player signals derived from a single batched pass. */
type SquadPlayerSignal = {
  player: { id: string; name: string; jersey: number | null; position: string | null };
  assessment: AvailabilityAssessment;
  injuries: Array<{ status: "active" | "recovering"; severity: string }>;
  correctiveAvg: number;
  correctiveActive: number;
  correctiveCount: number;
  correctiveRisk: "low" | "moderate" | "high" | null;
  redFlagDays: number;
  acwr: number | null;
  monotony: number | null;
  acute: number;
  chronic: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function aggregateSquadSignals(supabase: any): Promise<SquadPlayerSignal[]> {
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

  const availByPlayer = new Map<string, { state: string }>();
  for (const r of (availRes.data ?? []) as Array<{ player_id: string; state: string }>) {
    if (!availByPlayer.has(r.player_id)) availByPlayer.set(r.player_id, { state: r.state });
  }

  const injuriesByPlayer = new Map<
    string,
    Array<{ status: "active" | "recovering"; severity: string }>
  >();
  for (const r of (injuriesRes.data ?? []) as Array<{
    player_id: string;
    status: "active" | "recovering";
    severity: string;
  }>) {
    const list = injuriesByPlayer.get(r.player_id) ?? [];
    list.push({ status: r.status, severity: r.severity });
    injuriesByPlayer.set(r.player_id, list);
  }

  type CAgg = { active: number; sumCompletion: number; count: number };
  const correctiveByPlayer = new Map<string, CAgg>();
  for (const r of (assignmentsRes.data ?? []) as Array<{
    player_id: string;
    status: string;
    completion_pct: number | string | null;
  }>) {
    const cur = correctiveByPlayer.get(r.player_id) ?? { active: 0, sumCompletion: 0, count: 0 };
    cur.sumCompletion += Number(r.completion_pct ?? 0);
    cur.count += 1;
    if (r.status === "pending" || r.status === "in_progress") cur.active += 1;
    correctiveByPlayer.set(r.player_id, cur);
  }

  const redFlagsByPlayer = new Map<string, number>();
  for (const r of (wellnessRes.data ?? []) as Array<{
    player_id: string;
    submission_date: string;
    score: number | null;
  }>) {
    if (r.score === null) continue;
    if (Number(r.score) < thresholds.amber) {
      redFlagsByPlayer.set(r.player_id, (redFlagsByPlayer.get(r.player_id) ?? 0) + 1);
    }
  }

  const dailyByPlayer = new Map<string, Map<string, number>>();
  for (const r of (srpeRes.data ?? []) as Array<{
    player_id: string;
    session_date: string;
    session_load: number | string | null;
  }>) {
    const m = dailyByPlayer.get(r.player_id) ?? new Map<string, number>();
    m.set(r.session_date, (m.get(r.session_date) ?? 0) + Number(r.session_load ?? 0));
    dailyByPlayer.set(r.player_id, m);
  }

  return players.map((p): SquadPlayerSignal => {
    const daily = dailyByPlayer.get(p.id) ?? new Map<string, number>();
    const load = computeLoadFromDaily(daily);
    const cagg = correctiveByPlayer.get(p.id) ?? { active: 0, sumCompletion: 0, count: 0 };
    const completionAvg =
      cagg.count > 0 ? Math.round((cagg.sumCompletion / cagg.count) * 100) / 100 : 0;
    const complianceScore = Math.round(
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
    const injuries = injuriesByPlayer.get(p.id) ?? [];
    const redFlagDays = redFlagsByPlayer.get(p.id) ?? 0;
    const assessment = assessAvailability({
      current_state: availByPlayer.get(p.id)?.state ?? null,
      injuries,
      corrective_risk: correctiveRisk,
      acwr: load.acwr,
      monotony: load.monotony,
      wellness_red_flags_7d: redFlagDays,
    });
    return {
      player: p,
      assessment,
      injuries,
      correctiveAvg: completionAvg,
      correctiveActive: cagg.active,
      correctiveCount: cagg.count,
      correctiveRisk,
      redFlagDays,
      acwr: load.acwr,
      monotony: load.monotony,
      acute: load.acute,
      chronic: load.chronic,
    };
  });
}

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

    const signals = await aggregateSquadSignals(supabase);

    const rows: SquadAvailabilityRow[] = signals.map((s) => ({
      player_id: s.player.id,
      player_name: s.player.name,
      jersey_number: s.player.jersey,
      primary_position: s.player.position,
      category: s.assessment.category,
      score: s.assessment.score,
      primary_reason: s.assessment.primary_reason,
      indicators: s.assessment.indicators,
    }));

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

/* ============================================================
 * getSquadIntelligence() — squad-level analytics + insights
 * Reuses aggregateSquadSignals(); no per-player fan-out.
 * ============================================================ */

export const getSquadIntelligence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SquadIntelligence> => {
    const { supabase, userId } = context;
    await requireAnyPermission(supabase, userId, [
      "players.view",
      "players.manage",
      "availability.view",
      "availability.manage",
    ]);

    const signals = await aggregateSquadSignals(supabase);
    const total = signals.length;

    const totals = {
      available: 0,
      monitor: 0,
      limited: 0,
      unavailable: 0,
    };
    let scoreSum = 0;
    let acwrSum = 0;
    let acwrN = 0;
    let monoSum = 0;
    let monoN = 0;
    let highAcwr = 0;
    let highMono = 0;
    let spike = 0;
    const redFlagDaysArr: number[] = [];
    let redFlagPlayers = 0;
    let activeInjuryPlayers = 0;
    let recoveringInjuryPlayers = 0;
    const severityCounts: Record<string, number> = {};
    const positionInjured = new Map<string | null, Set<string>>();
    let correctiveActivePlayers = 0;
    let compSum = 0;
    let compN = 0;
    let lowCompliance = 0;

    for (const s of signals) {
      totals[s.assessment.category] += 1;
      scoreSum += s.assessment.score;
      if (s.acwr !== null) {
        acwrSum += s.acwr;
        acwrN += 1;
        if (s.acwr > 1.5) highAcwr += 1;
      }
      if (s.monotony !== null) {
        monoSum += s.monotony;
        monoN += 1;
        if (s.monotony > 2) highMono += 1;
      }
      // Spike: acute > chronic * 1.5 using 7d/28d totals
      const chronicNormalized = (s.chronic / 28) * 7;
      if (chronicNormalized > 0 && s.acute > chronicNormalized * 1.5) spike += 1;

      if (s.redFlagDays > 0) {
        redFlagPlayers += 1;
        redFlagDaysArr.push(s.redFlagDays);
      }

      const hasActive = s.injuries.some((i) => i.status === "active");
      const hasRecovering = s.injuries.some((i) => i.status === "recovering");
      if (hasActive) activeInjuryPlayers += 1;
      if (hasRecovering) recoveringInjuryPlayers += 1;
      for (const inj of s.injuries) {
        severityCounts[inj.severity] = (severityCounts[inj.severity] ?? 0) + 1;
      }
      if (hasActive || hasRecovering) {
        const key = s.player.position;
        const set = positionInjured.get(key) ?? new Set<string>();
        set.add(s.player.id);
        positionInjured.set(key, set);
      }

      if (s.correctiveActive > 0) correctiveActivePlayers += 1;
      if (s.correctiveCount > 0) {
        compSum += s.correctiveAvg;
        compN += 1;
      }
      if (s.correctiveRisk === "high") lowCompliance += 1;
    }

    const top_load_risks = [...signals]
      .filter((s) => s.acwr !== null || s.monotony !== null)
      .sort((a, b) => (b.acwr ?? 0) - (a.acwr ?? 0))
      .slice(0, 5)
      .map((s) => ({
        player_id: s.player.id,
        player_name: s.player.name,
        acwr: s.acwr,
        monotony: s.monotony,
      }));

    const top_wellness_concerns = [...signals]
      .filter((s) => s.redFlagDays > 0)
      .sort((a, b) => b.redFlagDays - a.redFlagDays)
      .slice(0, 5)
      .map((s) => ({
        player_id: s.player.id,
        player_name: s.player.name,
        red_flag_days: s.redFlagDays,
      }));

    const top_low_compliance = [...signals]
      .filter((s) => s.correctiveRisk === "high")
      .sort((a, b) => a.correctiveAvg - b.correctiveAvg)
      .slice(0, 5)
      .map((s) => ({
        player_id: s.player.id,
        player_name: s.player.name,
        completion_pct: s.correctiveAvg,
        active: s.correctiveActive,
      }));

    const categoryOrder: Record<AvailabilityCategory, number> = {
      unavailable: 0,
      limited: 1,
      monitor: 2,
      available: 3,
    };
    const top_concerns = [...signals]
      .filter((s) => s.assessment.category !== "available")
      .sort((a, b) => {
        const d = categoryOrder[a.assessment.category] - categoryOrder[b.assessment.category];
        if (d !== 0) return d;
        return a.assessment.score - b.assessment.score;
      })
      .slice(0, 8)
      .map((s) => ({
        player_id: s.player.id,
        player_name: s.player.name,
        category: s.assessment.category,
        score: s.assessment.score,
        primary_reason: s.assessment.primary_reason,
      }));

    const concentrated_positions = [...positionInjured.entries()]
      .map(([position, set]) => ({
        position: position ?? "Unassigned",
        count: set.size,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const avg_red_flag_days =
      redFlagDaysArr.length > 0
        ? Math.round((redFlagDaysArr.reduce((a, b) => a + b, 0) / redFlagDaysArr.length) * 100) /
          100
        : 0;

    const totalsFull = { players: total, ...totals };

    // ── Wellness intelligence (Phase 3C) ────────────────────────
    // Fetch last 14 days of submissions + answers for all players in one
    // batched pass, then compute per-player intelligence and aggregate.
    const cutoff14 = isoDaysAgo(13);
    const [wiSubsRes, wiThresholds, wiQuestions] = await Promise.all([
      supabase
        .from("wellness_submissions")
        .select(
          "id,player_id,submission_date,score,wellness_answers(question_id,question_key,value)",
        )
        .gte("submission_date", cutoff14),
      loadWellnessThresholds(supabase),
      loadWellnessQuestionMeta(supabase),
    ]);
    if (wiSubsRes.error) throw new Error(wiSubsRes.error.message);
    const subsByPlayer = new Map<string, WellnessSubmissionRow[]>();
    for (const s of (wiSubsRes.data ?? []) as WellnessSubmissionRow[]) {
      const list = subsByPlayer.get(s.player_id) ?? [];
      list.push(s);
      subsByPlayer.set(s.player_id, list);
    }
    const wiCounts = {
      declining_players: 0,
      poor_sleep_players: 0,
      high_fatigue_players: 0,
      high_soreness_players: 0,
      high_stress_players: 0,
    };
    const wiAffected: SquadIntelligence["wellness_intelligence"]["affected"] = {
      declining: [],
      poor_sleep: [],
      high_fatigue: [],
      high_soreness: [],
      high_stress: [],
    };
    for (const s of signals) {
      const rows = subsByPlayer.get(s.player.id) ?? [];
      if (rows.length === 0) continue;
      const daily = buildDailyWellness(rows, wiQuestions);
      const wi = computeWellnessIntelligence(daily, wiThresholds);
      const entry = { player_id: s.player.id, player_name: s.player.name };
      if (wi.trend.direction === "declining") {
        wiCounts.declining_players += 1;
        wiAffected.declining.push(entry);
      }
      for (const f of wi.risk_flags) {
        if (f.key === "POOR_SLEEP") {
          wiCounts.poor_sleep_players += 1;
          wiAffected.poor_sleep.push(entry);
        } else if (f.key === "HIGH_FATIGUE") {
          wiCounts.high_fatigue_players += 1;
          wiAffected.high_fatigue.push(entry);
        } else if (f.key === "HIGH_SORENESS") {
          wiCounts.high_soreness_players += 1;
          wiAffected.high_soreness.push(entry);
        } else if (f.key === "HIGH_STRESS") {
          wiCounts.high_stress_players += 1;
          wiAffected.high_stress.push(entry);
        }
      }
    }

    const intel: SquadIntelligence = {
      generated_at: new Date().toISOString(),
      totals: totalsFull,
      readiness: {
        squad_readiness_score: total > 0 ? Math.round(scoreSum / total) : 0,
        availability_rate: total > 0 ? Math.round((totals.available / total) * 100) / 100 : 0,
      },
      load: {
        avg_acwr: acwrN > 0 ? Math.round((acwrSum / acwrN) * 100) / 100 : null,
        high_acwr_players: highAcwr,
        avg_monotony: monoN > 0 ? Math.round((monoSum / monoN) * 100) / 100 : null,
        high_monotony_players: highMono,
        spike_players: spike,
        top_load_risks,
      },
      wellness: {
        red_flag_players_7d: redFlagPlayers,
        avg_red_flag_days,
        top_wellness_concerns,
      },
      wellness_intelligence: {
        ...wiCounts,
        affected: wiAffected,
      },
      injuries: {
        active_players: activeInjuryPlayers,
        recovering_players: recoveringInjuryPlayers,
        by_severity: severityCounts,
        concentrated_positions,
      },
      corrective: {
        players_with_active_assignments: correctiveActivePlayers,
        avg_completion_pct: compN > 0 ? Math.round((compSum / compN) * 100) / 100 : 0,
        low_compliance_players: lowCompliance,
        top_low_compliance,
      },
      availability: { top_concerns },
      insights: [],
    };

    intel.insights = buildSquadInsights({
      totals: intel.totals,
      load: {
        high_acwr_players: intel.load.high_acwr_players,
        high_monotony_players: intel.load.high_monotony_players,
        spike_players: intel.load.spike_players,
      },
      wellness: { red_flag_players_7d: intel.wellness.red_flag_players_7d },
      injuries: {
        active_players: intel.injuries.active_players,
        concentrated_positions: intel.injuries.concentrated_positions,
      },
      corrective: { low_compliance_players: intel.corrective.low_compliance_players },
    });

    return intel;
  });
