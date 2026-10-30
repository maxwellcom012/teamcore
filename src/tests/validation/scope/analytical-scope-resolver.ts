// Stage F2 — pure TEST-ONLY scope resolver (Revision 5.11 locked baseline).
// No production imports, no I/O, no database. Inputs are never mutated.
import {
  COVERAGE_GAP_TOLERANCE_MS,
  EXCLUSION_RANKS,
  EXTRA_TIME_PERIODS,
  QUICK_REGAIN_MAX_INDEX_DISTANCE,
  STANDARD_PERIODS,
  TIMING_DRIFT_TOLERANCE_PPM,
  TIMING_JITTER_TOLERANCE_MS,
  rankOf,
  type EventOrderCertification,
  type EventOrderState,
  type LocalEventWindowCertification,
  type MatchResolution,
  type MatchScopeCandidate,
  type MetricContext,
  type MetricGate,
  type MetricKind,
  type OrderDiagnosticCode,
  type PeriodId,
  type PeriodResolution,
  type QuickRegainInput,
  type ScopeExclusionReason,
  type ScopeResolutionResult,
  type ScopeVersion,
  type SourceDiagnosticCode,
  type TimingCertification,
  type TimingDiagnosticCode,
  type ToleratedCoverageGap,
  type ToleratedCoverageTelemetry,
  type VideoSourceRecord,
} from "./analytical-scope-contract";

const byRank = (a: ScopeExclusionReason, b: ScopeExclusionReason) => rankOf(a) - rankOf(b);
const uniqSorted = (r: ScopeExclusionReason[]) => [...new Set(r)].sort(byRank);

export function isValidHttpUrl(raw: string): boolean {
  if (typeof raw !== "string" || raw.trim() === "") return false;
  try {
    const u = new URL(raw.trim());
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.length > 0;
  } catch {
    return false;
  }
}

function sourceRegistrationDiagnostic(s: VideoSourceRecord): SourceDiagnosticCode | null {
  if (s.kind === "local_file") return "local_file_source_ineligible";
  if (s.kind === "url") return isValidHttpUrl(s.source_url) ? null : "invalid_url_syntax";
  return s.storage_reference && s.storage_reference.trim() !== "" ? null : "empty_server_storage_reference";
}

// ---------------- Coverage ----------------
interface CoverageOutcome {
  status: "complete" | "partial" | "unverified";
  telemetry: ToleratedCoverageTelemetry | null;
  diagnostics: Record<string, SourceDiagnosticCode[]>;
}

function evaluateCoverage(m: MatchScopeCandidate, period: PeriodId, officialSeconds: number | null, eligible: VideoSourceRecord[]): CoverageOutcome {
  const diagnostics: Record<string, SourceDiagnosticCode[]> = {};
  const add = (id: string, c: SourceDiagnosticCode) => ((diagnostics[id] ??= []).includes(c) ? null : diagnostics[id].push(c));
  const registered = new Set(m.video_sources.map((s) => s.source_id));
  for (const ev of m.coverage_evidence) {
    if (!registered.has(ev.source_id)) add(ev.source_id, "unregistered_source_evidence");
  }
  const durationValid = typeof officialSeconds === "number" && Number.isFinite(officialSeconds) && officialSeconds > 0;
  const intervals: Array<[number, number]> = [];
  for (const s of eligible) {
    if (!durationValid) { add(s.source_id, "official_period_duration_missing_or_invalid"); continue; }
    const evs = m.coverage_evidence.filter((e) => e.source_id === s.source_id);
    if (evs.length === 0) { add(s.source_id, "missing_coverage_evidence"); continue; }
    if (evs.length > 1) { add(s.source_id, "duplicate_source_evidence_conflict"); continue; }
    const ev = evs[0];
    if (ev.period !== period || s.period !== period) { add(s.source_id, "evidence_scope_mismatch"); continue; }
    let ok = true;
    if (!ev.verification_evidence_ref || ev.verification_evidence_ref.trim() === "") { add(s.source_id, "missing_verification_evidence_ref"); ok = false; }
    // optical_tracking_clock alone never establishes whistle-to-whistle coverage;
    // every method needs substantiated start AND end boundaries.
    if (!ev.is_independently_aligned || ev.verification_method === "unverified" || ev.verification_method === "optical_tracking_clock" || !ev.verified_start_boundary || !ev.verified_end_boundary) {
      add(s.source_id, "source_alignment_unverified" as never);
      add(s.source_id, "source_interval_alignment_unverified");
      diagnostics[s.source_id] = diagnostics[s.source_id].filter((c) => (c as string) !== "source_alignment_unverified");
      ok = false;
    }
    const a = ev.start_offset_seconds, b = ev.end_offset_seconds;
    if (!Number.isFinite(a) || !Number.isFinite(b)) { add(s.source_id, "invalid_interval_bounds"); continue; }
    if (a < 0) { add(s.source_id, "source_interval_negative_start"); ok = false; }
    if (b <= a) { add(s.source_id, "source_interval_inverted_or_zero"); ok = false; }
    const endMs = Math.round(officialSeconds! * 1000);
    let bMs = Math.round(b * 1000);
    if (bMs > endMs + COVERAGE_GAP_TOLERANCE_MS) { add(s.source_id, "source_interval_exceeds_end_tolerance"); ok = false; }
    else if (bMs > endMs) { add(s.source_id, "derived_interval_clamped_to_official_end"); bMs = endMs; }
    if (ok) intervals.push([Math.round(a * 1000), bMs]);
  }
  if (!durationValid || intervals.length === 0) return { status: "unverified", telemetry: null, diagnostics };

  const endMs = Math.round(officialSeconds! * 1000);
  intervals.sort((x, y) => x[0] - y[0]);
  const merged: Array<[number, number]> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }
  const gaps: ToleratedCoverageGap[] = [];
  if (merged[0][0] > 0) gaps.push({ gap_type: "start", start_ms: 0, end_ms: merged[0][0], duration_ms: merged[0][0] });
  for (let i = 1; i < merged.length; i++) {
    gaps.push({ gap_type: "internal", start_ms: merged[i - 1][1], end_ms: merged[i][0], duration_ms: merged[i][0] - merged[i - 1][1] });
  }
  const lastEnd = merged[merged.length - 1][1];
  if (lastEnd < endMs) gaps.push({ gap_type: "end", start_ms: lastEnd, end_ms: endMs, duration_ms: endMs - lastEnd });

  if (gaps.some((g) => g.duration_ms > COVERAGE_GAP_TOLERANCE_MS)) return { status: "partial", telemetry: null, diagnostics };
  const telemetry: ToleratedCoverageTelemetry = {
    tolerated_gap_detected: gaps.length > 0,
    tolerated_gap_count: gaps.length,
    max_tolerated_gap_ms: gaps.reduce((mx, g) => Math.max(mx, g.duration_ms), 0),
    total_tolerated_gap_ms: gaps.reduce((s, g) => s + g.duration_ms, 0),
    tolerated_gaps: gaps,
  };
  return { status: "complete", telemetry, diagnostics };
}

// ---------------- Period / match ----------------
function resolvePeriod(m: MatchScopeCandidate, period: PeriodId): PeriodResolution {
  const reasons: ScopeExclusionReason[] = [];
  const source_diagnostics: Record<string, SourceDiagnosticCode[]> = {};
  const evidence = m.periods.filter((p) => p.period === period);
  const base = { period, telemetry: null as ToleratedCoverageTelemetry | null, source_diagnostics };
  if (evidence.length !== 1) {
    return { ...base, primary_reason: "required_period_configuration_invalid", secondary_reasons: [], coverage_status: "unverified" };
  }
  const p = evidence[0];
  if (p.played_status === "unknown") reasons.push("period_play_status_unknown");
  else if (p.played_status === "not_played" && p.tagged_event_count > 0) reasons.push("period_event_contradiction");
  else if (p.played_status === "not_played") reasons.push("required_period_configuration_invalid");
  else if (p.tagged_event_count === 0 && !p.independent_play_verified) reasons.push("zero_events_unverified_play");

  const sources = m.video_sources.filter((s) => s.period === period);
  let coverage_status: PeriodResolution["coverage_status"] = "unverified";
  let telemetry: ToleratedCoverageTelemetry | null = null;
  if (sources.length === 0) {
    reasons.push("missing_required_period_video");
  } else {
    const eligible: VideoSourceRecord[] = [];
    for (const s of sources) {
      const d = sourceRegistrationDiagnostic(s);
      if (d) (source_diagnostics[s.source_id] ??= []).push(d);
      else eligible.push(s);
    }
    const hasInvalidUrl = sources.some((s) => s.kind === "url" && !isValidHttpUrl(s.source_url));
    const allIneligibleKind = sources.every((s) => s.kind === "local_file" || (s.kind === "server" && sourceRegistrationDiagnostic(s) !== null));
    if (eligible.length === 0) {
      if (hasInvalidUrl) reasons.push("invalid_video_url_format");
      else if (allIneligibleKind) reasons.push("ineligible_video_source_kind");
    } else {
      const cov = evaluateCoverage(m, period, p.official_duration_seconds, eligible);
      for (const [id, codes] of Object.entries(cov.diagnostics)) {
        source_diagnostics[id] = [...new Set([...(source_diagnostics[id] ?? []), ...codes])];
      }
      coverage_status = cov.status;
      telemetry = cov.telemetry;
      if (cov.status === "unverified") reasons.push("period_coverage_unverified");
      if (cov.status === "partial") reasons.push("period_coverage_partial");
    }
  }
  const sorted = uniqSorted(reasons);
  return { period, primary_reason: sorted[0] ?? null, secondary_reasons: sorted.slice(1), coverage_status, telemetry, source_diagnostics };
}

export type ExtraTimeResolution = "required" | "not_required" | "unresolved";

export function resolveExtraTime(m: MatchScopeCandidate): ExtraTimeResolution {
  const etEvents = m.periods.filter((p) => EXTRA_TIME_PERIODS.includes(p.period)).some((p) => p.tagged_event_count > 0);
  const et = m.extra_time;
  if (!et) return etEvents ? "unresolved" : "not_required";
  if (et.source === "unverified_metadata" || et.played === null) return "unresolved";
  if (et.played) return "required";
  return etEvents ? "unresolved" : "not_required";
}

const excluded = (m: MatchScopeCandidate, r: ScopeExclusionReason): MatchResolution => ({
  match_id: m.match_id, is_eligible: false, primary_reason: r, secondary_reasons: [], periods: [],
});

export function resolveMatch(m: MatchScopeCandidate, version: ScopeVersion = "video_eligible_v1"): MatchResolution {
  if (m.archived) return excluded(m, "archived");
  if (m.is_training) return excluded(m, "training_match");
  if (m.status === "abandoned" || m.abandoned) return excluded(m, "abandoned_match");
  if (m.status !== "completed") return excluded(m, "incomplete_status");
  if (version === "legacy_completed_v1") {
    return { match_id: m.match_id, is_eligible: true, primary_reason: null, secondary_reasons: [], periods: [] };
  }
  const et = resolveExtraTime(m);
  const required: PeriodId[] = [...STANDARD_PERIODS, ...(et === "required" ? EXTRA_TIME_PERIODS : [])];
  const periods = required.map((p) => resolvePeriod(m, p));
  const all: ScopeExclusionReason[] = periods.flatMap((p) => (p.primary_reason ? [p.primary_reason, ...p.secondary_reasons] : []));
  if (et === "unresolved") all.push("extra_time_status_unresolved");
  const sorted = uniqSorted(all);
  return {
    match_id: m.match_id,
    is_eligible: sorted.length === 0,
    primary_reason: sorted[0] ?? null,
    secondary_reasons: sorted.slice(1),
    periods,
  };
}

export function resolveScope(candidates: MatchScopeCandidate[], version: ScopeVersion = "video_eligible_v1"): ScopeResolutionResult {
  const results = candidates.map((c) => resolveMatch(c, version));
  const primary_counts: ScopeResolutionResult["primary_counts"] = {};
  for (const r of results) if (r.primary_reason) primary_counts[r.primary_reason] = (primary_counts[r.primary_reason] ?? 0) + 1;
  return {
    scope_version: version,
    total_evaluated: candidates.length,
    included_match_ids: results.filter((r) => r.is_eligible).map((r) => r.match_id),
    excluded: results.filter((r) => !r.is_eligible),
    primary_counts,
  };
}

export const ALL_RANKS = EXCLUSION_RANKS;

// ---------------- Event order ----------------
export interface OrderStateResult { state: EventOrderState; valid: boolean; diagnostics: OrderDiagnosticCode[] }

export function resolveEventOrderState(c: EventOrderCertification): OrderStateResult {
  const invalid: OrderStateResult = { state: "D", valid: false, diagnostics: ["event_order_certification_evidence_contradiction"] };
  const nums = [c.tie_group_count, c.unresolved_order_groups, c.max_tie_group_size];
  if (nums.some((n) => !Number.isInteger(n) || n < 0)) return invalid;
  if (c.status === "uncertified") return { state: "D", valid: true, diagnostics: [] };
  if (c.tie_group_count === 0) {
    if (c.boundary_ties_detected || c.interior_ties_detected || c.unresolved_order_groups > 0 || c.max_tie_group_size > 1) return invalid;
  } else {
    if (c.max_tie_group_size < 2) return invalid;
    if (c.unresolved_order_groups > c.tie_group_count) return invalid;
    if (!c.boundary_ties_detected && !c.interior_ties_detected) return invalid;
  }
  if (c.status === "certified") {
    if (c.boundary_ties_detected) return invalid;
    if (c.tie_group_count === 0) return { state: "A", valid: true, diagnostics: [] };
    return { state: "B", valid: true, diagnostics: [] };
  }
  // unresolved
  if (!c.boundary_ties_detected || c.tie_group_count === 0) return invalid;
  return { state: "C", valid: true, diagnostics: [] };
}

export function timingDiagnostics(t: TimingCertification): TimingDiagnosticCode[] {
  const d: TimingDiagnosticCode[] = [];
  if (t.status !== "certified") d.push("timing_source_unverified");
  if (!t.anchor_present) d.push("clock_anchor_missing");
  if (t.jitter_ms === null || t.jitter_ms > TIMING_JITTER_TOLERANCE_MS) d.push("clock_jitter_exceeds_tolerance");
  if (t.drift_ppm === null || t.drift_ppm > TIMING_DRIFT_TOLERANCE_PPM) d.push("clock_drift_exceeds_tolerance");
  return d;
}

const ORDER_BOUNDARY: MetricKind[] = ["start_reason", "end_outcome", "transition_origin", "end_third"];
const TIME_METRICS: MetricKind[] = ["possession_duration", "tempo", "fast_attack"];

export function metricGate(metric: MetricKind | string, order: EventOrderState, timing: TimingCertification, ctx: MetricContext): MetricGate {
  if (ORDER_BOUNDARY.includes(metric as MetricKind)) {
    if (order === "A") return { eligible: true };
    if (order === "B" && !ctx.boundary_varies) return { eligible: true };
    return { eligible: false, reason: "order_unresolved" };
  }
  if (metric === "actions_to_final_third") {
    if (order === "A") return { eligible: true };
    if (order === "B" && !ctx.boundary_varies && !ctx.interior_count_varies) return { eligible: true };
    return { eligible: false, reason: "order_unresolved" };
  }
  if (TIME_METRICS.includes(metric as MetricKind)) {
    if (timingDiagnostics(timing).length > 0) return { eligible: false, reason: "timing_unverified" };
    if (order === "A") return { eligible: true };
    if ((order === "B" || order === "C") && !ctx.boundary_varies) return { eligible: true };
    if (order === "D" && ctx.external_interval_anchors) return { eligible: true };
    return { eligible: false, reason: "order_unresolved" };
  }
  return { eligible: false, reason: "out_of_scope" };
}

// ---------------- Quick Regain ----------------
export interface QuickRegainResult { eligible: boolean; index_distance: number | null; diagnostics: OrderDiagnosticCode[]; via: "global" | "local_certification" | null }

const hasDuplicates = (ids: string[]) => new Set(ids).size !== ids.length;

export function validateLocalCertification(cert: LocalEventWindowCertification, input: QuickRegainInput): boolean {
  if (!cert || cert.certification_version !== "v1" || !cert.certification_id?.trim()) return false;
  if (cert.match_id !== input.match_id || cert.sequence_id !== input.sequence_id) return false;
  if (cert.turnover_event_id !== input.turnover_event_id || cert.recovery_event_id !== input.recovery_event_id) return false;
  if (cert.turnover_event_id === cert.recovery_event_id) return false;
  const p = cert.provenance;
  if (!p || p.status !== "verified" || !p.verification_evidence_ref?.trim() || !p.audited_by?.trim() || !p.verified_at?.trim()) return false;
  if (p.verification_method !== "manual_event_order_audit" && p.verification_method !== "verified_video_timecode_ordering") return false;
  const w = cert.window_event_ids;
  if (!Array.isArray(w) || hasDuplicates(w)) return false;
  const ti = w.indexOf(cert.turnover_event_id), ri = w.indexOf(cert.recovery_event_id);
  if (ti < 0 || ri < 0 || ri <= ti) return false;
  const inv = cert.invariants;
  if (!inv.is_window_membership_invariant || !inv.is_turnover_preceding_recovery_invariant || !inv.is_attribution_invariant) return false;
  if (inv.invariant_index_distance !== ri - ti) return false;
  if (inv.invariant_index_distance < 1 || inv.invariant_index_distance > QUICK_REGAIN_MAX_INDEX_DISTANCE) return false;
  return true;
}

export function resolveQuickRegain(input: QuickRegainInput): QuickRegainResult {
  // `input.quick_regain_eligible` is intentionally never read.
  const fail = (d: OrderDiagnosticCode[] = [], dist: number | null = null): QuickRegainResult => ({ eligible: false, index_distance: dist, diagnostics: d, via: null });
  if (hasDuplicates(input.ordered_event_ids)) return fail(["duplicate_event_ids"]);
  const ti = input.ordered_event_ids.indexOf(input.turnover_event_id);
  const ri = input.ordered_event_ids.indexOf(input.recovery_event_id);
  const dist = ti >= 0 && ri >= 0 ? ri - ti : null;
  const sameGroup = input.tie_groups.some((g) => g.includes(input.turnover_event_id) && g.includes(input.recovery_event_id));
  if (sameGroup) return fail([], dist);
  const endpointTied = input.tie_groups.some((g) => g.length > 1 && (g.includes(input.turnover_event_id) || g.includes(input.recovery_event_id)));
  const globalOk = dist !== null && dist >= 1 && dist <= QUICK_REGAIN_MAX_INDEX_DISTANCE;
  const order = resolveEventOrderState(input.order);
  if (!order.valid) return fail(order.diagnostics, dist);
  if (order.state === "A") return globalOk ? { eligible: true, index_distance: dist, diagnostics: [], via: "global" } : fail([], dist);
  if (order.state === "B") return globalOk && !endpointTied ? { eligible: true, index_distance: dist, diagnostics: [], via: "global" } : fail([], dist);
  // State C / D: only an independently validated local certification may qualify.
  const cert = input.local_certification;
  if (!cert) return fail([], dist);
  if (!validateLocalCertification(cert, input)) return fail(["local_window_certification_invalid"], dist);
  if (order.state === "C" && endpointTied) return fail([], dist);
  return { eligible: true, index_distance: cert.invariants.invariant_index_distance, diagnostics: [], via: "local_certification" };
}
