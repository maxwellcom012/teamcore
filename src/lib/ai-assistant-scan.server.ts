// Deterministic detection engine for the AI Staff Assistant.
// SERVER-ONLY: never import into client-reachable modules at top level.
// Called from src/lib/ai-assistant.functions.ts and the cron hook route.

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { notifyPermission } from "@/lib/push-triggers.server";
import { loadActiveDedupeKeys, runAiAlertLifecycle } from "@/lib/ai-alerts/lifecycle.server";
import type {
  AiAlertCategory,
  AiAlertSeverity,
  AiAssistantSettings,
} from "@/lib/ai-assistant.shared";

type Finding = {
  category: AiAlertCategory;
  severity: AiAlertSeverity;
  player_id: string | null;
  player_name: string | null;
  title: string;
  summary: string;
  recommendation: string;
  evidence: Record<string, unknown>;
  // A stable string used to dedupe against existing OPEN alerts.
  dedupe_key: string;
};

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

async function loadSettings(): Promise<AiAssistantSettings> {
  const { data } = await supabaseAdmin
    .from("ai_assistant_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  return (data ?? {
    srpe_spike_ratio: 1.5,
    srpe_monotony_threshold: 2.0,
    absence_count_14d: 3,
    late_count_14d: 2,
    wellness_drop_points: 15,
    wellness_absolute_floor: 50,
    corrective_lag_day: 5,
    corrective_lag_pct: 40,
    categories_enabled: [
      "load_spike",
      "monotony",
      "absence_pattern",
      "wellness_drop",
      "corrective_lag",
    ],
    push_min_severity: "critical",
    stale_alert_days: 14,
    dedupe_window_days: 7,
  }) as unknown as AiAssistantSettings;
}

async function loadPlayerNames(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const { data } = await supabaseAdmin
    .from("players")
    .select("id, first_name, last_name, display_name")
    .in("id", ids);
  for (const p of (data ?? []) as Array<{
    id: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
  }>) {
    map.set(
      p.id,
      p.display_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Player",
    );
  }
  return map;
}

// --- Detectors ---------------------------------------------------------------

async function detectLoadSpike(s: AiAssistantSettings): Promise<Finding[]> {
  // Compare last 7d avg daily load to prior 21d avg. Spike if ratio > threshold.
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 28);
  const { data } = await supabaseAdmin
    .from("srpe_submissions")
    .select("player_id, session_date, rpe, duration_minutes")
    .gte("session_date", iso(from))
    .lte("session_date", iso(today));

  const perPlayer = new Map<string, { recent: number[]; base: number[] }>();
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - 7);
  const cutoffStr = iso(cutoff);

  for (const r of (data ?? []) as Array<{
    player_id: string;
    session_date: string;
    rpe: number | null;
    duration_minutes: number | null;
  }>) {
    const load = (r.rpe ?? 0) * (r.duration_minutes ?? 0);
    if (!load) continue;
    const entry = perPlayer.get(r.player_id) ?? { recent: [], base: [] };
    if (r.session_date >= cutoffStr) entry.recent.push(load);
    else entry.base.push(load);
    perPlayer.set(r.player_id, entry);
  }

  const findings: Finding[] = [];
  const names = await loadPlayerNames([...perPlayer.keys()]);
  for (const [pid, { recent, base }] of perPlayer) {
    if (recent.length < 2 || base.length < 4) continue;
    const avgR = recent.reduce((a, b) => a + b, 0) / recent.length;
    const avgB = base.reduce((a, b) => a + b, 0) / base.length;
    if (avgB <= 0) continue;
    const ratio = avgR / avgB;
    if (ratio < s.srpe_spike_ratio) continue;
    const severity: AiAlertSeverity = ratio >= s.srpe_spike_ratio + 0.5 ? "critical" : "warning";
    const name = names.get(pid) ?? "Player";
    findings.push({
      category: "load_spike",
      severity,
      player_id: pid,
      player_name: name,
      title: `${name}: training load spike`,
      summary: `Last 7-day average sRPE load is ${Math.round(
        avgR,
      )} vs 21-day baseline ${Math.round(avgR / ratio)} (×${ratio.toFixed(2)}).`,
      recommendation:
        "Consider deloading tomorrow, verify recovery quality, and confirm with the athlete before the next high-intensity block.",
      evidence: {
        avg_recent: Math.round(avgR),
        avg_baseline: Math.round(avgB),
        ratio: Number(ratio.toFixed(2)),
        window_days: 7,
      },
      dedupe_key: `load_spike:${pid}:${iso(today)}`,
    });
  }
  return findings;
}

async function detectMonotony(s: AiAssistantSettings): Promise<Finding[]> {
  // Foster's monotony = mean(load) / stdev(load) over last 7 days.
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 7);
  const { data } = await supabaseAdmin
    .from("srpe_submissions")
    .select("player_id, rpe, duration_minutes")
    .gte("session_date", iso(from))
    .lte("session_date", iso(today));

  const perPlayer = new Map<string, number[]>();
  for (const r of (data ?? []) as Array<{
    player_id: string;
    rpe: number | null;
    duration_minutes: number | null;
  }>) {
    const load = (r.rpe ?? 0) * (r.duration_minutes ?? 0);
    if (!load) continue;
    const arr = perPlayer.get(r.player_id) ?? [];
    arr.push(load);
    perPlayer.set(r.player_id, arr);
  }

  const findings: Finding[] = [];
  const names = await loadPlayerNames([...perPlayer.keys()]);
  for (const [pid, loads] of perPlayer) {
    if (loads.length < 4) continue;
    const mean = loads.reduce((a, b) => a + b, 0) / loads.length;
    const variance = loads.reduce((a, b) => a + (b - mean) ** 2, 0) / loads.length;
    const sd = Math.sqrt(variance);
    if (sd === 0) continue;
    const monotony = mean / sd;
    if (monotony < s.srpe_monotony_threshold) continue;
    const name = names.get(pid) ?? "Player";
    findings.push({
      category: "monotony",
      severity: monotony >= s.srpe_monotony_threshold + 0.5 ? "critical" : "warning",
      player_id: pid,
      player_name: name,
      title: `${name}: high training monotony`,
      summary: `Foster monotony is ${monotony.toFixed(2)} across the last 7 days — daily load is too uniform.`,
      recommendation:
        "Introduce a lighter recovery day or vary session intensity to reduce monotony and injury risk.",
      evidence: {
        monotony: Number(monotony.toFixed(2)),
        mean_load: Math.round(mean),
        stdev_load: Math.round(sd),
        sessions: loads.length,
      },
      dedupe_key: `monotony:${pid}:${iso(today)}`,
    });
  }
  return findings;
}

async function detectAbsencePattern(s: AiAssistantSettings): Promise<Finding[]> {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 14);
  const { data } = await supabaseAdmin
    .from("attendance_records")
    .select("player_id, status, session:attendance_sessions!inner(session_date, deleted_at)")
    .gte("session.session_date", iso(from))
    .lte("session.session_date", iso(today));

  const counts = new Map<string, { absent: number; late: number }>();
  for (const r of (data ?? []) as Array<{
    player_id: string;
    status: string;
    session: { session_date: string; deleted_at: string | null } | null;
  }>) {
    if (!r.session || r.session.deleted_at) continue;
    const c = counts.get(r.player_id) ?? { absent: 0, late: 0 };
    if (r.status === "absent") c.absent += 1;
    else if (r.status === "late") c.late += 1;
    counts.set(r.player_id, c);
  }

  const findings: Finding[] = [];
  const names = await loadPlayerNames([...counts.keys()]);
  for (const [pid, c] of counts) {
    const trippedAbsent = c.absent >= s.absence_count_14d;
    const trippedLate = c.late >= s.late_count_14d;
    if (!trippedAbsent && !trippedLate) continue;
    const name = names.get(pid) ?? "Player";
    const severity: AiAlertSeverity =
      trippedAbsent && c.absent >= s.absence_count_14d + 2 ? "critical" : "warning";
    findings.push({
      category: "absence_pattern",
      severity,
      player_id: pid,
      player_name: name,
      title: `${name}: repeated ${trippedAbsent ? "absences" : "late arrivals"}`,
      summary: `${c.absent} absences and ${c.late} late arrivals in the last 14 days.`,
      recommendation:
        "Reach out for a personal check-in and confirm scheduling; log any excused absences.",
      evidence: {
        absent_14d: c.absent,
        late_14d: c.late,
        window_days: 14,
      },
      dedupe_key: `absence_pattern:${pid}:${iso(today)}`,
    });
  }
  return findings;
}

async function detectWellnessDrop(s: AiAssistantSettings): Promise<Finding[]> {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - 14);
  const { data } = await supabaseAdmin
    .from("wellness_submissions")
    .select("player_id, submission_date, score")
    .gte("submission_date", iso(from))
    .lte("submission_date", iso(today))
    .not("score", "is", null);

  const perPlayer = new Map<string, { recent: number[]; base: number[] }>();
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - 3);
  const cutoffStr = iso(cutoff);
  for (const r of (data ?? []) as Array<{
    player_id: string;
    submission_date: string;
    score: number | null;
  }>) {
    if (r.score == null) continue;
    const entry = perPlayer.get(r.player_id) ?? { recent: [], base: [] };
    if (r.submission_date >= cutoffStr) entry.recent.push(r.score);
    else entry.base.push(r.score);
    perPlayer.set(r.player_id, entry);
  }

  const findings: Finding[] = [];
  const names = await loadPlayerNames([...perPlayer.keys()]);
  for (const [pid, { recent, base }] of perPlayer) {
    if (recent.length === 0 || base.length < 3) continue;
    const avgR = recent.reduce((a, b) => a + b, 0) / recent.length;
    const avgB = base.reduce((a, b) => a + b, 0) / base.length;
    const drop = avgB - avgR;
    const belowFloor = avgR < s.wellness_absolute_floor;
    if (drop < s.wellness_drop_points && !belowFloor) continue;
    const severity: AiAlertSeverity =
      belowFloor || drop >= s.wellness_drop_points + 10 ? "critical" : "warning";
    const name = names.get(pid) ?? "Player";
    findings.push({
      category: "wellness_drop",
      severity,
      player_id: pid,
      player_name: name,
      title: `${name}: wellness score dropped`,
      summary: `Last 3-day average wellness is ${avgR.toFixed(0)} vs 14-day baseline ${avgB.toFixed(0)} (Δ ${(avgB - avgR).toFixed(0)}).`,
      recommendation:
        "Review the breakdown (sleep, fatigue, stress, soreness), consider a modified session, and check in with the athlete.",
      evidence: {
        avg_recent: Number(avgR.toFixed(1)),
        avg_baseline: Number(avgB.toFixed(1)),
        drop: Number((avgB - avgR).toFixed(1)),
        below_floor: belowFloor,
      },
      dedupe_key: `wellness_drop:${pid}:${iso(today)}`,
    });
  }
  return findings;
}

async function detectCorrectiveLag(s: AiAssistantSettings): Promise<Finding[]> {
  const { data } = await supabaseAdmin
    .from("corrective_assignments")
    .select("id, player_id, start_date, end_date, status, completion_pct")
    .is("deleted_at", null)
    .in("status", ["pending", "in_progress"]);

  const findings: Finding[] = [];
  const today = new Date();
  const playerIds = ((data ?? []) as Array<{ player_id: string | null }>)
    .map((r) => r.player_id)
    .filter((x): x is string => !!x);
  const names = await loadPlayerNames([...new Set(playerIds)]);

  for (const a of (data ?? []) as Array<{
    id: string;
    player_id: string | null;
    start_date: string | null;
    end_date: string | null;
    status: string;
    completion_pct: number | null;
  }>) {
    if (!a.player_id || !a.start_date) continue;
    const start = new Date(a.start_date);
    const daysIn = Math.floor((today.getTime() - start.getTime()) / 86_400_000);
    if (daysIn < s.corrective_lag_day) continue;
    const pct = a.completion_pct ?? 0;
    if (pct >= s.corrective_lag_pct) continue;
    const name = names.get(a.player_id) ?? "Player";
    const severity: AiAlertSeverity =
      pct < 10 && daysIn >= s.corrective_lag_day + 2 ? "critical" : "warning";
    findings.push({
      category: "corrective_lag",
      severity,
      player_id: a.player_id,
      player_name: name,
      title: `${name}: corrective program behind schedule`,
      summary: `Assigned ${daysIn} days ago, only ${pct.toFixed(0)}% complete.`,
      recommendation:
        "Nudge the athlete, verify exercise clarity, and re-schedule missed sessions before the block closes.",
      evidence: {
        assignment_id: a.id,
        days_since_start: daysIn,
        completion_pct: Number(pct),
      },
      dedupe_key: `corrective_lag:${a.id}`,
    });
  }
  return findings;
}

// --- Persist + push ----------------------------------------------------------

export type ScanResult = {
  scanned: string[];
  created: number;
  skipped: number;
  pushed: number;
  /** Housekeeping applied before this scan. */
  lifecycle: { reviewed: number; expired: number; superseded: number; stillOpen: number };
};

const SEV_RANK: Record<AiAlertSeverity, number> = { info: 0, warning: 1, critical: 2 };

export async function runAiAssistantScan(): Promise<ScanResult> {
  const s = await loadSettings();
  const enabled = new Set(s.categories_enabled);
  const findings: Finding[] = [];

  if (enabled.has("load_spike")) findings.push(...(await detectLoadSpike(s)));
  if (enabled.has("monotony")) findings.push(...(await detectMonotony(s)));
  if (enabled.has("absence_pattern")) findings.push(...(await detectAbsencePattern(s)));
  if (enabled.has("wellness_drop")) findings.push(...(await detectWellnessDrop(s)));
  if (enabled.has("corrective_lag")) findings.push(...(await detectCorrectiveLag(s)));

  // Lifecycle first: expire aged-out alerts and collapse duplicates, so the
  // dedupe below compares against a queue that reflects today.
  const lifecycle = await runAiAlertLifecycle();

  // Dedupe on two levels: the detector's own key, and one situation per
  // player + category. An alert that is still open, acknowledged or snoozed
  // blocks a new copy of the same situation.
  const activeKeys = await loadActiveDedupeKeys();

  const toInsert = findings
    .filter(
      (f) =>
        !activeKeys.has(f.dedupe_key) &&
        !activeKeys.has(`${f.category}:${f.player_id ?? "team"}`),
    )
    .map((f) => ({
      severity: f.severity,
      category: f.category,
      player_id: f.player_id,
      title: f.title,
      summary: f.summary,
      recommendation: f.recommendation,
      evidence: { ...f.evidence, dedupe_key: f.dedupe_key, player_name: f.player_name },
    }));

  let pushed = 0;
  if (toInsert.length > 0) {
    const { data: inserted, error } = await supabaseAdmin
      .from("ai_alerts")
      .insert(toInsert)
      .select("id, severity, title, summary");
    if (error) throw new Error(error.message);

    // Push notifications for severities >= configured floor
    const minRank = SEV_RANK[s.push_min_severity];
    const toPush = (inserted ?? []) as Array<{
      id: string;
      severity: AiAlertSeverity;
      title: string;
      summary: string;
    }>;
    for (const a of toPush) {
      if (SEV_RANK[a.severity] < minRank) continue;
      try {
        await notifyPermission("ai.view", {
          title: `⚠️ ${a.title}`,
          body: a.summary,
          url: "/ai-assistant",
          tag: `ai-alert-${a.id}`,
        });
        await supabaseAdmin
          .from("ai_alerts")
          .update({ push_sent_at: new Date().toISOString() })
          .eq("id", a.id);
        pushed += 1;
      } catch (err) {
        console.warn("[ai-assistant] push failed", (err as Error).message);
      }
    }
  }

  return {
    scanned: [...enabled],
    created: toInsert.length,
    skipped: findings.length - toInsert.length,
    pushed,
    lifecycle,
  };
}
