// Stage F2 — isolated synthetic validation (Revision 5.11). Synthetic fixtures only.
// No production analytics imports, no database, no real or frozen match data.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  EXCLUSION_RANKS,
  rankOf,
  type EventOrderCertification,
  type LocalEventWindowCertification,
  type MatchScopeCandidate,
  type MetricContext,
  type PeriodEvidence,
  type QuickRegainInput,
  type SourceCoverageEvidence,
  type TimingCertification,
  type VideoSourceRecord,
} from "@/tests/validation/scope/analytical-scope-contract";
import {
  isValidHttpUrl,
  metricGate,
  resolveEventOrderState,
  resolveExtraTime,
  resolveMatch,
  resolveQuickRegain,
  resolveScope,
  timingDiagnostics,
  validateLocalCertification,
} from "@/tests/validation/scope/analytical-scope-resolver";

const HALF = 2700; // 45 min official duration (seconds)

const period = (p: PeriodEvidence["period"], o: Partial<PeriodEvidence> = {}): PeriodEvidence => ({
  period: p, played_status: "played", tagged_event_count: 50, independent_play_verified: false, official_duration_seconds: HALF, ...o,
});
const server = (id: string, p: VideoSourceRecord["period"]): VideoSourceRecord => ({ source_id: id, kind: "server", period: p, storage_reference: `videos/${id}.mp4` });
const ev = (id: string, p: SourceCoverageEvidence["period"], start = 0, end = HALF, o: Partial<SourceCoverageEvidence> = {}): SourceCoverageEvidence => ({
  source_id: id, period: p, start_offset_seconds: start, end_offset_seconds: end, is_independently_aligned: true,
  verification_method: "official_whistle_anchor", verification_evidence_ref: `audit-${id}`, verified_start_boundary: true, verified_end_boundary: true, ...o,
});
const goodMatch = (o: Partial<MatchScopeCandidate> = {}): MatchScopeCandidate => ({
  match_id: "m1", status: "completed", abandoned: false, archived: false, is_training: false,
  periods: [period("first_half"), period("second_half")], extra_time: null,
  video_sources: [server("h1", "first_half"), server("h2", "second_half")],
  coverage_evidence: [ev("h1", "first_half"), ev("h2", "second_half")], ...o,
});
const snapshot = (x: unknown) => JSON.parse(JSON.stringify(x));

describe("F2 hierarchy & match-level precedence", () => {
  it("TC-01 hierarchy has exactly 14 locked ranks in order", () => {
    expect(EXCLUSION_RANKS.length).toBe(14);
    expect(rankOf("archived")).toBe(1);
    expect(rankOf("extra_time_status_unresolved")).toBe(8);
    expect(rankOf("period_coverage_unverified")).toBe(13);
    expect(rankOf("period_coverage_partial")).toBe(14);
  });
  it("TC-02 fully covered completed match is eligible", () => {
    const r = resolveMatch(goodMatch());
    expect(r.is_eligible).toBe(true);
    expect(r.primary_reason).toBeNull();
  });
  it("TC-03 archived outranks training and abandonment", () => {
    expect(resolveMatch(goodMatch({ archived: true, is_training: true, abandoned: true })).primary_reason).toBe("archived");
  });
  it("TC-04 training outranks incomplete status", () => {
    expect(resolveMatch(goodMatch({ is_training: true, status: "live" })).primary_reason).toBe("training_match");
  });
  it.each(["scheduled", "live", "cancelled"] as const)("TC-05 status %s → incomplete_status", (s) => {
    expect(resolveMatch(goodMatch({ status: s })).primary_reason).toBe("incomplete_status");
  });
  it("TC-06 abandoned match → abandoned_match (Rank 4), video not inspected", () => {
    const r = resolveMatch(goodMatch({ status: "abandoned", video_sources: [] }));
    expect(r.primary_reason).toBe("abandoned_match");
    expect(r.periods).toEqual([]);
    expect(resolveMatch(goodMatch({ abandoned: true })).primary_reason).toBe("abandoned_match");
  });
  it("TC-07 legacy_completed_v1 ignores video but keeps status gates", () => {
    expect(resolveMatch(goodMatch({ video_sources: [] }), "legacy_completed_v1").is_eligible).toBe(true);
    expect(resolveMatch(goodMatch({ status: "live" }), "legacy_completed_v1").primary_reason).toBe("incomplete_status");
    expect(resolveMatch(goodMatch({ abandoned: true }), "legacy_completed_v1").primary_reason).toBe("abandoned_match");
  });
  it("TC-08 conservation: total = included + Σ primary counts", () => {
    const set = [
      goodMatch({ match_id: "a" }), goodMatch({ match_id: "b", archived: true }), goodMatch({ match_id: "c", is_training: true }),
      goodMatch({ match_id: "d", status: "live" }), goodMatch({ match_id: "e", video_sources: [] }), goodMatch({ match_id: "f" }),
    ];
    const r = resolveScope(set);
    const sum = Object.values(r.primary_counts).reduce((s, n) => s + (n ?? 0), 0);
    expect(r.total_evaluated).toBe(6);
    expect(r.included_match_ids).toEqual(["a", "f"]);
    expect(r.included_match_ids.length + sum).toBe(6);
    expect(r.primary_counts.missing_required_period_video).toBe(1);
  });
  it("TC-09 resolver does not mutate its input", () => {
    const m = goodMatch({ coverage_evidence: [ev("h1", "first_half", 0, HALF + 0.3), ev("h2", "second_half")] });
    const before = snapshot(m);
    resolveScope([m]);
    expect(m).toEqual(before);
    expect(m.coverage_evidence[0].end_offset_seconds).toBe(HALF + 0.3);
  });
});

describe("F2 period predicates (Ranks 5–9)", () => {
  it("TC-10 unknown play status → Rank 5", () => {
    expect(resolveMatch(goodMatch({ periods: [period("first_half", { played_status: "unknown" }), period("second_half")] })).primary_reason).toBe("period_play_status_unknown");
  });
  it("TC-11 Rank 6 only when not_played with events", () => {
    const r = resolveMatch(goodMatch({ periods: [period("first_half", { played_status: "not_played", tagged_event_count: 3 }), period("second_half")] }));
    expect(r.primary_reason).toBe("period_event_contradiction");
  });
  it("TC-12 played + zero events + unverified → Rank 9, never Rank 6", () => {
    const r = resolveMatch(goodMatch({ periods: [period("first_half", { tagged_event_count: 0 }), period("second_half")] }));
    expect(r.primary_reason).toBe("zero_events_unverified_play");
    expect(r.secondary_reasons).not.toContain("period_event_contradiction");
  });
  it("TC-13 played + zero events + independent verification → eligible", () => {
    expect(resolveMatch(goodMatch({ periods: [period("first_half", { tagged_event_count: 0, independent_play_verified: true }), period("second_half")] })).is_eligible).toBe(true);
  });
  it("TC-14 missing or duplicated required period evidence → Rank 7", () => {
    expect(resolveMatch(goodMatch({ periods: [period("first_half")] })).primary_reason).toBe("required_period_configuration_invalid");
    expect(resolveMatch(goodMatch({ periods: [period("first_half"), period("first_half"), period("second_half")] })).primary_reason).toBe("required_period_configuration_invalid");
  });
});

describe("F2 video sources (Ranks 10–12) and TC-18", () => {
  it("TC-15 no source for a required period → Rank 10", () => {
    expect(resolveMatch(goodMatch({ video_sources: [server("h1", "first_half")] })).primary_reason).toBe("missing_required_period_video");
  });
  it("TC-16 URL syntax: only http/https accepted", () => {
    expect(isValidHttpUrl("https://cdn.club.test/h1.mp4")).toBe(true);
    expect(isValidHttpUrl("http://cdn.club.test/h1.mp4")).toBe(true);
    expect(isValidHttpUrl("ftp://files.club.local/h2.mp4")).toBe(false);
    expect(isValidHttpUrl("blob:https://x/1")).toBe(false);
    expect(isValidHttpUrl("")).toBe(false);
  });
  it("TC-17 only local_file sources → Rank 12", () => {
    const m = goodMatch({ video_sources: [server("h1", "first_half"), { source_id: "l", kind: "local_file", period: "second_half" }] });
    const r = resolveMatch(m);
    expect(r.primary_reason).toBe("ineligible_video_source_kind");
    expect(r.periods[1].source_diagnostics.l).toEqual(["local_file_source_ineligible"]);
  });
  it("TC-18 local_file + invalid FTP URL → Rank 11, secondaries [] at match and period", () => {
    const m = goodMatch({
      video_sources: [
        server("h1", "first_half"),
        { source_id: "A", kind: "local_file", period: "second_half", local_path: "/tmp/video-h2.mp4" },
        { source_id: "B", kind: "url", period: "second_half", source_url: "ftp://files.club.local/h2.mp4" },
      ],
      coverage_evidence: [ev("h1", "first_half")],
    });
    const r = resolveMatch(m);
    expect(r.primary_reason).toBe("invalid_video_url_format");
    expect(r.secondary_reasons).toEqual([]);
    const h2 = r.periods.find((p) => p.period === "second_half")!;
    expect(h2.primary_reason).toBe("invalid_video_url_format");
    expect(h2.secondary_reasons).toEqual([]);
    expect(h2.source_diagnostics.A).toEqual(["local_file_source_ineligible"]);
    expect(h2.source_diagnostics.B).toEqual(["invalid_url_syntax"]);
  });
  it("TC-19 empty server storage reference only → Rank 12 with diagnostic", () => {
    const m = goodMatch({ video_sources: [server("h1", "first_half"), { source_id: "s", kind: "server", period: "second_half", storage_reference: "  " }] });
    const r = resolveMatch(m);
    expect(r.primary_reason).toBe("ineligible_video_source_kind");
    expect(r.periods[1].source_diagnostics.s).toEqual(["empty_server_storage_reference"]);
  });
  it("TC-20 invalid source isolated when a valid peer covers the period", () => {
    const m = goodMatch({ video_sources: [...goodMatch().video_sources, { source_id: "l", kind: "local_file", period: "second_half" }] });
    const r = resolveMatch(m);
    expect(r.is_eligible).toBe(true);
    expect(r.periods[1].source_diagnostics.l).toEqual(["local_file_source_ineligible"]);
  });
});

describe("F2 coverage evidence & intervals (Ranks 13–14)", () => {
  const h2 = (e: SourceCoverageEvidence[]) => resolveMatch(goodMatch({ coverage_evidence: [ev("h1", "first_half"), ...e] })).periods[1];
  it("TC-21 missing coverage evidence → Rank 13", () => {
    const p = h2([]);
    expect(p.primary_reason).toBe("period_coverage_unverified");
    expect(p.source_diagnostics.h2).toEqual(["missing_coverage_evidence"]);
  });
  it("TC-22 duplicate evidence → conflict, Rank 13", () => {
    const p = h2([ev("h2", "second_half"), ev("h2", "second_half", 0, 100)]);
    expect(p.primary_reason).toBe("period_coverage_unverified");
    expect(p.source_diagnostics.h2).toContain("duplicate_source_evidence_conflict");
  });
  it("TC-23 evidence for unregistered source is flagged", () => {
    const p = h2([ev("h2", "second_half"), ev("ghost", "second_half")]);
    expect(p.source_diagnostics.ghost).toContain("unregistered_source_evidence");
  });
  it("TC-24 evidence period mismatch → evidence_scope_mismatch", () => {
    const p = h2([ev("h2", "first_half")]);
    expect(p.source_diagnostics.h2).toContain("evidence_scope_mismatch");
    expect(p.primary_reason).toBe("period_coverage_unverified");
  });
  it("TC-25 empty verification ref fails closed", () => {
    const p = h2([ev("h2", "second_half", 0, HALF, { verification_evidence_ref: " " })]);
    expect(p.source_diagnostics.h2).toContain("missing_verification_evidence_ref");
    expect(p.primary_reason).toBe("period_coverage_unverified");
  });
  it.each([
    ["not independently aligned", { is_independently_aligned: false }],
    ["method unverified", { verification_method: "unverified" as const }],
    ["optical_tracking_clock alone", { verification_method: "optical_tracking_clock" as const }],
    ["kickoff anchor without end boundary", { verified_end_boundary: false }],
    ["missing start boundary", { verified_start_boundary: false }],
  ])("TC-26 %s → alignment unverified, Rank 13", (_l, o) => {
    const p = h2([ev("h2", "second_half", 0, HALF, o)]);
    expect(p.source_diagnostics.h2).toContain("source_interval_alignment_unverified");
    expect(p.primary_reason).toBe("period_coverage_unverified");
  });
  it("TC-27 manual_sync_audit with both boundaries qualifies", () => {
    expect(h2([ev("h2", "second_half", 0, HALF, { verification_method: "manual_sync_audit" })]).coverage_status).toBe("complete");
  });
  it("TC-28 interval bound validation", () => {
    expect(h2([ev("h2", "second_half", Number.NaN, HALF)]).source_diagnostics.h2).toContain("invalid_interval_bounds");
    expect(h2([ev("h2", "second_half", -1, HALF)]).source_diagnostics.h2).toContain("source_interval_negative_start");
    expect(h2([ev("h2", "second_half", 100, 100)]).source_diagnostics.h2).toContain("source_interval_inverted_or_zero");
  });
  it("TC-29 missing official duration → Rank 13 with diagnostic", () => {
    const m = goodMatch({ periods: [period("first_half"), period("second_half", { official_duration_seconds: null })] });
    const p = resolveMatch(m).periods[1];
    expect(p.primary_reason).toBe("period_coverage_unverified");
    expect(p.source_diagnostics.h2).toContain("official_period_duration_missing_or_invalid");
  });
  it("TC-30 overrun ≤500ms is clamped and disclosed; raw preserved", () => {
    const p = h2([ev("h2", "second_half", 0, HALF + 0.5)]);
    expect(p.coverage_status).toBe("complete");
    expect(p.source_diagnostics.h2).toEqual(["derived_interval_clamped_to_official_end"]);
  });
  it("TC-31 overrun >500ms excluded from union", () => {
    const p = h2([ev("h2", "second_half", 0, HALF + 0.501)]);
    expect(p.source_diagnostics.h2).toContain("source_interval_exceeds_end_tolerance");
    expect(p.primary_reason).toBe("period_coverage_unverified");
  });
  it("TC-32 post-period footage cannot fill a missing start", () => {
    const p = h2([ev("h2", "second_half", 2, HALF + 0.4)]);
    expect(p.primary_reason).toBe("period_coverage_partial");
  });
  it("TC-33 multi-source union covers the period", () => {
    const m = goodMatch({
      video_sources: [server("h1", "first_half"), server("a", "second_half"), server("b", "second_half")],
      coverage_evidence: [ev("h1", "first_half"), ev("a", "second_half", 0, 1500), ev("b", "second_half", 1400, HALF)],
    });
    const r = resolveMatch(m);
    expect(r.is_eligible).toBe(true);
    expect(r.periods[1].telemetry?.tolerated_gap_detected).toBe(false);
  });
  it("TC-34 two internal 300ms gaps are tolerated and fully disclosed", () => {
    const m = goodMatch({
      video_sources: [server("h1", "first_half"), server("a", "second_half"), server("b", "second_half"), server("c", "second_half")],
      coverage_evidence: [ev("h1", "first_half"), ev("a", "second_half", 0, 1000), ev("b", "second_half", 1000.3, 2000), ev("c", "second_half", 2000.3, HALF)],
    });
    const t = resolveMatch(m).periods[1].telemetry!;
    expect(t.tolerated_gap_detected).toBe(true);
    expect(t.tolerated_gap_count).toBe(2);
    expect(t.max_tolerated_gap_ms).toBe(300);
    expect(t.total_tolerated_gap_ms).toBe(600);
    expect(t.tolerated_gaps).toEqual([
      { gap_type: "internal", start_ms: 1_000_000, end_ms: 1_000_300, duration_ms: 300 },
      { gap_type: "internal", start_ms: 2_000_000, end_ms: 2_000_300, duration_ms: 300 },
    ]);
  });
  it("TC-35 start/end gaps typed; 500ms tolerated, 501ms partial", () => {
    const ok = h2([ev("h2", "second_half", 0.5, HALF - 0.2)]);
    expect(ok.coverage_status).toBe("complete");
    expect(ok.telemetry!.tolerated_gaps.map((g) => [g.gap_type, g.duration_ms])).toEqual([["start", 500], ["end", 200]]);
    expect(h2([ev("h2", "second_half", 0.501, HALF)]).primary_reason).toBe("period_coverage_partial");
    expect(h2([ev("h2", "second_half", 0, HALF - 0.501)]).primary_reason).toBe("period_coverage_partial");
  });
  it("TC-36 internal gap >500ms → Rank 14", () => {
    const m = goodMatch({
      video_sources: [server("h1", "first_half"), server("a", "second_half"), server("b", "second_half")],
      coverage_evidence: [ev("h1", "first_half"), ev("a", "second_half", 0, 1000), ev("b", "second_half", 1001, HALF)],
    });
    expect(resolveMatch(m).primary_reason).toBe("period_coverage_partial");
  });
  it("TC-37 match primary = lowest rank across periods; others secondary", () => {
    const m = goodMatch({ periods: [period("first_half", { played_status: "unknown" }), period("second_half")], coverage_evidence: [ev("h1", "first_half")] });
    const r = resolveMatch(m);
    expect(r.primary_reason).toBe("period_play_status_unknown");
    expect(r.secondary_reasons).toEqual(["period_coverage_unverified"]);
  });
});

describe("F2 extra time derivation (Rank 8)", () => {
  const etPeriods = [period("first_half"), period("second_half"), period("extra_time_first", { official_duration_seconds: 900 }), period("extra_time_second", { official_duration_seconds: 900 })];
  const etSources = [server("h1", "first_half"), server("h2", "second_half"), server("e1", "extra_time_first"), server("e2", "extra_time_second")];
  const etEv = [ev("h1", "first_half"), ev("h2", "second_half"), ev("e1", "extra_time_first", 0, 900), ev("e2", "extra_time_second", 0, 900)];
  it("TC-38 no ET evidence and no ET events → not required", () => {
    expect(resolveExtraTime(goodMatch())).toBe("not_required");
  });
  it("TC-39 unverified metadata → Rank 8", () => {
    const r = resolveMatch(goodMatch({ extra_time: { played: true, source: "unverified_metadata" } }));
    expect(r.primary_reason).toBe("extra_time_status_unresolved");
  });
  it("TC-40 ET events without official evidence → Rank 8", () => {
    expect(resolveMatch(goodMatch({ periods: etPeriods })).primary_reason).toBe("extra_time_status_unresolved");
  });
  it("TC-41 official record ET played → ET periods required and covered", () => {
    const r = resolveMatch(goodMatch({ extra_time: { played: true, source: "official_match_record" }, periods: etPeriods, video_sources: etSources, coverage_evidence: etEv }));
    expect(r.is_eligible).toBe(true);
    expect(r.periods.map((p) => p.period)).toEqual(["first_half", "second_half", "extra_time_first", "extra_time_second"]);
  });
  it("TC-42 ET required but ET video missing → Rank 10", () => {
    const r = resolveMatch(goodMatch({ extra_time: { played: true, source: "competition_regulation" }, periods: etPeriods }));
    expect(r.primary_reason).toBe("missing_required_period_video");
  });
  it("TC-43 official not-played but ET events tagged → Rank 8", () => {
    expect(resolveMatch(goodMatch({ extra_time: { played: false, source: "official_match_record" }, periods: etPeriods })).primary_reason).toBe("extra_time_status_unresolved");
  });
});

const cert = (o: Partial<EventOrderCertification> = {}): EventOrderCertification => ({
  status: "certified", tie_group_count: 0, unresolved_order_groups: 0, max_tie_group_size: 0, boundary_ties_detected: false, interior_ties_detected: false, ...o,
});
const B = cert({ tie_group_count: 2, max_tie_group_size: 2, interior_ties_detected: true });
const C = cert({ status: "unresolved", tie_group_count: 2, unresolved_order_groups: 2, max_tie_group_size: 3, boundary_ties_detected: true });
const D = cert({ status: "uncertified" });

describe("F2 event-order state mapping & contradiction validation", () => {
  it("TC-44 canonical A/B/C/D mapping", () => {
    expect(resolveEventOrderState(cert()).state).toBe("A");
    expect(resolveEventOrderState(B).state).toBe("B");
    expect(resolveEventOrderState(C).state).toBe("C");
    expect(resolveEventOrderState(D).state).toBe("D");
    for (const c of [cert(), B, C, D]) expect(resolveEventOrderState(c).valid).toBe(true);
  });
  it.each([
    ["certified + boundary ties", cert({ tie_group_count: 1, max_tie_group_size: 2, boundary_ties_detected: true })],
    ["unresolved without boundary ties (never remapped to B)", cert({ status: "unresolved", tie_group_count: 1, max_tie_group_size: 2, interior_ties_detected: true })],
    ["zero tie groups + interior flag", cert({ interior_ties_detected: true })],
    ["zero tie groups + boundary flag", cert({ status: "unresolved", boundary_ties_detected: true })],
    ["negative counts", cert({ tie_group_count: -1 })],
    ["negative unresolved groups", cert({ unresolved_order_groups: -1 })],
    ["tie groups but max size < 2", cert({ tie_group_count: 1, max_tie_group_size: 1, interior_ties_detected: true })],
    ["unresolved groups exceed tie groups", cert({ tie_group_count: 1, unresolved_order_groups: 2, max_tie_group_size: 2, interior_ties_detected: true })],
    ["tie groups with no flags", cert({ tie_group_count: 1, max_tie_group_size: 2 })],
    ["zero ties but unresolved groups", cert({ unresolved_order_groups: 1 })],
  ])("TC-45 contradiction fails closed: %s", (_l, c) => {
    const r = resolveEventOrderState(c);
    expect(r.valid).toBe(false);
    expect(r.state).toBe("D");
    expect(r.diagnostics).toEqual(["event_order_certification_evidence_contradiction"]);
  });
});

const T_OK: TimingCertification = { status: "certified", jitter_ms: 200, drift_ppm: 50, anchor_present: true };
const T_BAD: TimingCertification = { status: "coarse", jitter_ms: null, drift_ppm: null, anchor_present: false };
const ctx = (o: Partial<MetricContext> = {}): MetricContext => ({ boundary_varies: false, interior_count_varies: false, external_interval_anchors: false, ...o });

describe("F2 orthogonal order vs timing certification", () => {
  it("TC-46 timing diagnostics thresholds (500ms jitter, 100ppm drift)", () => {
    expect(timingDiagnostics(T_OK)).toEqual([]);
    expect(timingDiagnostics({ ...T_OK, jitter_ms: 500, drift_ppm: 100 })).toEqual([]);
    expect(timingDiagnostics({ ...T_OK, jitter_ms: 501 })).toEqual(["clock_jitter_exceeds_tolerance"]);
    expect(timingDiagnostics({ ...T_OK, drift_ppm: 101 })).toEqual(["clock_drift_exceeds_tolerance"]);
    expect(timingDiagnostics(T_BAD)).toEqual(["timing_source_unverified", "clock_anchor_missing", "clock_jitter_exceeds_tolerance", "clock_drift_exceeds_tolerance"]);
  });
  it("TC-47 certified order + uncertified timing: boundary metrics eligible, duration restricted", () => {
    expect(metricGate("start_reason", "A", T_BAD, ctx())).toEqual({ eligible: true });
    expect(metricGate("possession_duration", "A", T_BAD, ctx())).toEqual({ eligible: false, reason: "timing_unverified" });
  });
  it("TC-48 State B: boundary indicators eligible; actions_to_final_third restricted when count varies", () => {
    for (const m of ["start_reason", "end_outcome", "transition_origin", "end_third"]) expect(metricGate(m, "B", T_BAD, ctx({ interior_count_varies: true })).eligible).toBe(true);
    expect(metricGate("actions_to_final_third", "B", T_BAD, ctx({ interior_count_varies: true }))).toEqual({ eligible: false, reason: "order_unresolved" });
    expect(metricGate("actions_to_final_third", "B", T_BAD, ctx()).eligible).toBe(true);
  });
  it("TC-49 State C: order metrics restricted; duration only if endpoints invariant", () => {
    expect(metricGate("end_outcome", "C", T_OK, ctx())).toEqual({ eligible: false, reason: "order_unresolved" });
    expect(metricGate("tempo", "C", T_OK, ctx()).eligible).toBe(true);
    expect(metricGate("tempo", "C", T_OK, ctx({ boundary_varies: true }))).toEqual({ eligible: false, reason: "order_unresolved" });
  });
  it("TC-50 State D: order restricted; duration only with external anchors", () => {
    expect(metricGate("start_reason", "D", T_OK, ctx()).eligible).toBe(false);
    expect(metricGate("fast_attack", "D", T_OK, ctx()).eligible).toBe(false);
    expect(metricGate("fast_attack", "D", T_OK, ctx({ external_interval_anchors: true })).eligible).toBe(true);
  });
  it("TC-51 timing certification is never a prerequisite for order metrics", () => {
    for (const s of ["A", "B"] as const) expect(metricGate("transition_origin", s, T_BAD, ctx()).eligible).toBe(true);
  });
  it("TC-52 Direct Speed / Elapsed Stoppage are not F2 capabilities", () => {
    expect(metricGate("direct_speed", "A", T_OK, ctx())).toEqual({ eligible: false, reason: "out_of_scope" });
    expect(metricGate("elapsed_stoppage_time", "A", T_OK, ctx())).toEqual({ eligible: false, reason: "out_of_scope" });
  });
});

const ids = ["e1", "t", "x1", "x2", "x3", "r", "e7", "e8"];
const qr = (o: Partial<QuickRegainInput> = {}): QuickRegainInput => ({
  match_id: "m1", sequence_id: "s1", turnover_event_id: "t", recovery_event_id: "r", ordered_event_ids: ids, tie_groups: [], order: cert(), ...o,
});
const lc = (o: Partial<LocalEventWindowCertification> = {}, inv: Partial<LocalEventWindowCertification["invariants"]> = {}, prov: Partial<LocalEventWindowCertification["provenance"]> = {}): LocalEventWindowCertification => ({
  certification_id: "lc-1", certification_version: "v1", match_id: "m1", sequence_id: "s1", turnover_event_id: "t", recovery_event_id: "r",
  window_event_ids: ["t", "x1", "x2", "x3", "r"],
  provenance: { verification_method: "manual_event_order_audit", verification_evidence_ref: "audit-77", audited_by: "analyst-1", verified_at: "2026-10-30T00:00:00Z", status: "verified", ...prov },
  invariants: { is_window_membership_invariant: true, is_turnover_preceding_recovery_invariant: true, is_attribution_invariant: true, invariant_index_distance: 4, ...inv },
  ...o,
});

describe("F2 Quick Regain local event-window (≤5 event-index difference)", () => {
  it("TC-53 State A distance 4 eligible; 5 eligible; 6 ineligible", () => {
    expect(resolveQuickRegain(qr())).toMatchObject({ eligible: true, index_distance: 4, via: "global" });
    expect(resolveQuickRegain(qr({ recovery_event_id: "e7" })).index_distance).toBe(5);
    expect(resolveQuickRegain(qr({ recovery_event_id: "e7" })).eligible).toBe(true);
    expect(resolveQuickRegain(qr({ recovery_event_id: "e8" }))).toMatchObject({ eligible: false, index_distance: 6 });
  });
  it("TC-54 recovery before turnover is ineligible", () => {
    expect(resolveQuickRegain(qr({ turnover_event_id: "r", recovery_event_id: "t" })).eligible).toBe(false);
  });
  it("TC-55 duplicate event IDs fail closed", () => {
    expect(resolveQuickRegain(qr({ ordered_event_ids: [...ids, "x1"] }))).toMatchObject({ eligible: false, diagnostics: ["duplicate_event_ids"] });
  });
  it("TC-56 caller-supplied quick_regain_eligible flag is ignored", () => {
    expect(resolveQuickRegain(qr({ recovery_event_id: "e8", quick_regain_eligible: true })).eligible).toBe(false);
    expect(resolveQuickRegain(qr({ order: D, quick_regain_eligible: true })).eligible).toBe(false);
  });
  it("TC-57 turnover and recovery in the same tie group → ineligible in every state", () => {
    for (const order of [cert(), B, C]) expect(resolveQuickRegain(qr({ order, tie_groups: [["t", "r"]], local_certification: lc() })).eligible).toBe(false);
  });
  it("TC-58 State B: interior-only ties keep window invariant; endpoint ties invalidate", () => {
    expect(resolveQuickRegain(qr({ order: B, tie_groups: [["x1", "x2"]] })).eligible).toBe(true);
    expect(resolveQuickRegain(qr({ order: B, tie_groups: [["r", "e7"]] })).eligible).toBe(false);
  });
  it("TC-59 State C/D ineligible without local certification", () => {
    expect(resolveQuickRegain(qr({ order: C })).eligible).toBe(false);
    expect(resolveQuickRegain(qr({ order: D })).eligible).toBe(false);
  });
  it("TC-60 State C/D eligible with a valid local certification", () => {
    expect(resolveQuickRegain(qr({ order: C, tie_groups: [["e7", "e8"]], local_certification: lc() }))).toMatchObject({ eligible: true, via: "local_certification", index_distance: 4 });
    expect(resolveQuickRegain(qr({ order: D, local_certification: lc() })).eligible).toBe(true);
  });
  it("TC-61 State C: boundary ties touching the window endpoints block local certification", () => {
    expect(resolveQuickRegain(qr({ order: C, tie_groups: [["t", "e1"]], local_certification: lc() })).eligible).toBe(false);
  });
  it("TC-62 contradictory global order evidence fails closed", () => {
    const bad = cert({ status: "unresolved", tie_group_count: 1, max_tie_group_size: 2, interior_ties_detected: true });
    expect(resolveQuickRegain(qr({ order: bad, local_certification: lc() }))).toMatchObject({ eligible: false, diagnostics: ["event_order_certification_evidence_contradiction"] });
  });
  it.each([
    ["optical_tracking_clock method", lc({}, {}, { verification_method: "optical_tracking_clock" })],
    ["unverified provenance", lc({}, {}, { status: "unverified" })],
    ["rejected provenance", lc({}, {}, { status: "rejected" })],
    ["empty evidence ref", lc({}, {}, { verification_evidence_ref: " " })],
    ["missing auditor", lc({}, {}, { audited_by: "" })],
    ["empty certification id", lc({ certification_id: "" })],
    ["match scope mismatch", lc({ match_id: "m2" })],
    ["sequence scope mismatch", lc({ sequence_id: "s9" })],
    ["turnover id mismatch", lc({ turnover_event_id: "x1" })],
    ["duplicate window ids", lc({ window_event_ids: ["t", "x1", "x1", "x3", "r"] })],
    ["recovery precedes turnover in window", lc({ window_event_ids: ["r", "x1", "x2", "x3", "t"] })],
    ["membership not invariant", lc({}, { is_window_membership_invariant: false })],
    ["order not invariant", lc({}, { is_turnover_preceding_recovery_invariant: false })],
    ["attribution not invariant", lc({}, { is_attribution_invariant: false })],
    ["claimed distance disagrees with window", lc({}, { invariant_index_distance: 3 })],
    ["distance > 5", lc({ window_event_ids: ["t", "a", "b", "c", "d", "e", "r"] }, { invariant_index_distance: 6 })],
  ])("TC-63 local certification rejected: %s", (_l, c) => {
    const input = qr({ order: D, local_certification: c });
    expect(validateLocalCertification(c, input)).toBe(false);
    expect(resolveQuickRegain(input)).toMatchObject({ eligible: false, diagnostics: ["local_window_certification_invalid"] });
  });
  it("TC-64 verified_video_timecode_ordering is an accepted local method", () => {
    const c = lc({}, {}, { verification_method: "verified_video_timecode_ordering" });
    expect(resolveQuickRegain(qr({ order: D, local_certification: c })).eligible).toBe(true);
  });
});

describe("F2 isolation boundary", () => {
  it("TC-65 contract and resolver import no production modules", () => {
    for (const f of ["analytical-scope-contract.ts", "analytical-scope-resolver.ts"]) {
      const src = readFileSync(`src/tests/validation/scope/${f}`, "utf8");
      const imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
      for (const i of imports) expect(i.startsWith("./")).toBe(true);
      expect(src).not.toMatch(/supabase|@\/lib|@\/integrations|fetch\(/);
    }
  });
});
