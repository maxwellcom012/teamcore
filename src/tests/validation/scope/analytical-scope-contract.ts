// Stage F2 — Analytical Scope contracts (TEST-ONLY, Revision 5.11 locked baseline).
// Isolated validation contracts. Never import from application code.

export type ScopeVersion = "video_eligible_v1" | "legacy_completed_v1";

export type PeriodId = "first_half" | "second_half" | "extra_time_first" | "extra_time_second";
export const STANDARD_PERIODS: PeriodId[] = ["first_half", "second_half"];
export const EXTRA_TIME_PERIODS: PeriodId[] = ["extra_time_first", "extra_time_second"];

export const COVERAGE_GAP_TOLERANCE_MS = 500;
export const TIMING_JITTER_TOLERANCE_MS = 500;
export const TIMING_DRIFT_TOLERANCE_PPM = 100;
export const QUICK_REGAIN_MAX_INDEX_DISTANCE = 5;

/** Authoritative 14-rank exclusion hierarchy (rank = index + 1). */
export const EXCLUSION_RANKS = [
  "archived",
  "training_match",
  "incomplete_status",
  "abandoned_match",
  "period_play_status_unknown",
  "period_event_contradiction",
  "required_period_configuration_invalid",
  "extra_time_status_unresolved",
  "zero_events_unverified_play",
  "missing_required_period_video",
  "invalid_video_url_format",
  "ineligible_video_source_kind",
  "period_coverage_unverified",
  "period_coverage_partial",
] as const;
export type ScopeExclusionReason = (typeof EXCLUSION_RANKS)[number];
export const rankOf = (r: ScopeExclusionReason) => EXCLUSION_RANKS.indexOf(r) + 1;

export type SourceDiagnosticCode =
  | "local_file_source_ineligible"
  | "invalid_url_syntax"
  | "empty_server_storage_reference"
  | "duplicate_source_evidence_conflict"
  | "missing_coverage_evidence"
  | "unregistered_source_evidence"
  | "evidence_scope_mismatch"
  | "missing_verification_evidence_ref"
  | "invalid_interval_bounds"
  | "source_interval_negative_start"
  | "source_interval_inverted_or_zero"
  | "source_interval_alignment_unverified"
  | "official_period_duration_missing_or_invalid"
  | "source_interval_exceeds_end_tolerance"
  | "derived_interval_clamped_to_official_end";

export type TimingDiagnosticCode =
  | "clock_jitter_exceeds_tolerance"
  | "clock_drift_exceeds_tolerance"
  | "timing_source_unverified"
  | "clock_anchor_missing"
  | "timestamp_sequence_non_monotonic";

export type OrderDiagnosticCode =
  | "event_order_certification_evidence_contradiction"
  | "local_window_certification_invalid"
  | "duplicate_event_ids";

// ---------- Raw inputs ----------
export interface UrlVideoSource { source_id: string; kind: "url"; period: PeriodId; source_url: string }
export interface ServerVideoSource { source_id: string; kind: "server"; period: PeriodId; storage_reference: string }
export interface LocalFileVideoSource { source_id: string; kind: "local_file"; period: PeriodId; local_path?: string }
export type VideoSourceRecord = UrlVideoSource | ServerVideoSource | LocalFileVideoSource;

export type VerificationMethod = "official_whistle_anchor" | "manual_sync_audit" | "optical_tracking_clock" | "unverified";

export interface SourceCoverageEvidence {
  source_id: string;
  period: PeriodId;
  start_offset_seconds: number;
  end_offset_seconds: number;
  is_independently_aligned: boolean;
  verification_method: VerificationMethod;
  verification_evidence_ref: string;
  /** Boundaries substantiated by the referenced trusted verification record. */
  verified_start_boundary: boolean;
  verified_end_boundary: boolean;
}

export type PlayedStatus = "played" | "not_played" | "unknown";

export interface PeriodEvidence {
  period: PeriodId;
  played_status: PlayedStatus;
  tagged_event_count: number;
  independent_play_verified: boolean;
  official_duration_seconds: number | null;
}

export type ExtraTimeSource = "official_match_record" | "competition_regulation" | "unverified_metadata";
export interface ExtraTimeEvidence { played: boolean | null; source: ExtraTimeSource }

export type MatchStatus = "scheduled" | "live" | "completed" | "cancelled" | "abandoned";

export interface MatchScopeCandidate {
  match_id: string;
  status: MatchStatus;
  abandoned: boolean;
  archived: boolean;
  is_training: boolean;
  periods: PeriodEvidence[];
  extra_time: ExtraTimeEvidence | null;
  video_sources: VideoSourceRecord[];
  coverage_evidence: SourceCoverageEvidence[];
}

// ---------- Derived outputs ----------
export interface ToleratedCoverageGap { gap_type: "start" | "internal" | "end"; start_ms: number; end_ms: number; duration_ms: number }
export interface ToleratedCoverageTelemetry {
  tolerated_gap_detected: boolean;
  tolerated_gap_count: number;
  max_tolerated_gap_ms: number;
  total_tolerated_gap_ms: number;
  tolerated_gaps: ToleratedCoverageGap[];
}

export interface PeriodResolution {
  period: PeriodId;
  primary_reason: ScopeExclusionReason | null;
  secondary_reasons: ScopeExclusionReason[];
  coverage_status: "complete" | "partial" | "unverified" | "not_required";
  telemetry: ToleratedCoverageTelemetry | null;
  source_diagnostics: Record<string, SourceDiagnosticCode[]>;
}

export interface MatchResolution {
  match_id: string;
  is_eligible: boolean;
  primary_reason: ScopeExclusionReason | null;
  secondary_reasons: ScopeExclusionReason[];
  periods: PeriodResolution[];
}

export interface ScopeResolutionResult {
  scope_version: ScopeVersion;
  total_evaluated: number;
  included_match_ids: string[];
  excluded: MatchResolution[];
  primary_counts: Partial<Record<ScopeExclusionReason, number>>;
}

// ---------- Event order / timing ----------
export interface EventOrderCertification {
  status: "certified" | "unresolved" | "uncertified";
  tie_group_count: number;
  unresolved_order_groups: number;
  max_tie_group_size: number;
  boundary_ties_detected: boolean;
  interior_ties_detected: boolean;
}
export type EventOrderState = "A" | "B" | "C" | "D";

export interface TimingCertification {
  status: "certified" | "coarse" | "uncertified";
  jitter_ms: number | null;
  drift_ppm: number | null;
  anchor_present: boolean;
}

export type MetricKind =
  | "start_reason" | "end_outcome" | "transition_origin" | "end_third"
  | "actions_to_final_third" | "possession_duration" | "tempo" | "fast_attack";

export interface MetricContext {
  /** Admissible permutations change the metric's boundary events. */
  boundary_varies: boolean;
  /** Admissible permutations change the cumulative interior count. */
  interior_count_varies: boolean;
  /** Duration endpoints anchored by independently certified external anchors. */
  external_interval_anchors: boolean;
}

export type MetricGate = { eligible: true } | { eligible: false; reason: "order_unresolved" | "timing_unverified" | "out_of_scope" };

// ---------- Local event-window ----------
export interface LocalEventWindowCertification {
  certification_id: string;
  certification_version: "v1";
  match_id: string;
  sequence_id: string;
  turnover_event_id: string;
  recovery_event_id: string;
  window_event_ids: string[];
  provenance: {
    verification_method: "manual_event_order_audit" | "verified_video_timecode_ordering" | "optical_tracking_clock";
    verification_evidence_ref: string;
    audited_by: string;
    verified_at: string;
    status: "verified" | "unverified" | "rejected";
  };
  invariants: {
    is_window_membership_invariant: boolean;
    is_turnover_preceding_recovery_invariant: boolean;
    is_attribution_invariant: boolean;
    invariant_index_distance: number;
  };
}

export interface QuickRegainInput {
  match_id: string;
  sequence_id: string;
  turnover_event_id: string;
  recovery_event_id: string;
  /** Global ordered event IDs for the sequence (resolver checks uniqueness). */
  ordered_event_ids: string[];
  /** Unresolved tie groups as sets of event IDs. */
  tie_groups: string[][];
  order: EventOrderCertification;
  local_certification?: LocalEventWindowCertification | null;
  /** Caller-supplied flags are deliberately ignored by the resolver. */
  quick_regain_eligible?: boolean;
}
