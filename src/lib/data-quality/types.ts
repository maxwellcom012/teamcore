// Data Quality Audit — types only. Read-only diagnosis of the persisted
// match-analysis dataset. Nothing here writes, edits or re-tags an event.

export interface QualityMatchRow {
  id: string;
  kickoff_at: string;
  opponent_name: string | null;
  competition_name: string | null;
  status: string | null;
}

export interface QualityEventRow {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string | null;
  side: string | null;
  player_id: string | null;
  period: string | null;
  minute: number | null;
  second: number | null;
  x_start: number | null;
  y_start: number | null;
  x_end: number | null;
  y_end: number | null;
  video_start_ms: number | null;
}

export interface DataQualityDataset {
  matches: QualityMatchRow[];
  events: QualityEventRow[];
}

/** Coverage counters shared by the match table and the event-type matrix. */
export interface CoverageCounts {
  total: number;
  withLocation: number;
  withOutcome: number;
  withVideo: number;
  withPlayer: number;
  withPeriod: number;
}

export interface CoverageRow extends CoverageCounts {
  key: string;
  label: string;
  locationPct: number | null;
  outcomePct: number | null;
  videoPct: number | null;
  playerPct: number | null;
  periodPct: number | null;
  /** Worst-case reading of the row, used for the status column. */
  status: QualityStatus;
}

export interface OrderingQuality {
  total: number;
  withVideo: number;
  withClock: number;
  distinctClockSlots: number;
  /** Events sharing their period/minute/second slot with at least one other. */
  eventsInSharedSlots: number;
  sharedSlotPct: number | null;
  /** Best ordering signal available across the dataset. */
  signal: "video" | "clock" | "clock_coarse" | "tag_order";
}

export type QualityStatus = "reliable" | "needs_attention" | "critical";

export interface SpatialRow {
  eventType: string;
  total: number;
  withStart: number;
  withEnd: number;
  startPct: number | null;
  /** Event types whose analysis depends on a location. */
  locationMatters: boolean;
}

export interface OutcomeFamilyRow {
  family: string;
  attempts: number;
  successful: number;
  unsuccessful: number;
  neutralOrUntagged: number;
  completenessPct: number | null;
  reliability: "reliable" | "unreliable" | "unavailable";
  reason?: string;
}

export interface ShotAuditRow {
  totalShotRows: number;
  resolvedAttempts: number;
  duplicateRows: number;
  goalsLinkedToShots: number;
  standaloneGoals: number;
  withoutOutcome: number;
  withoutLocation: number;
  withoutPlayer: number;
  withoutPeriod: number;
  withoutVideo: number;
  /** True when resolution actually collapses paired goal+shot rows. */
  doubleCountingPrevented: boolean;
}

export type FindingPriority = "critical" | "high" | "medium" | "low";

export interface QualityFinding {
  id: string;
  title: string;
  priority: FindingPriority;
  /** What this missing data does to the analysis. */
  impact: string;
  detail: string;
  count: number;
}

export interface DataQualityAudit {
  dataset: {
    matches: number;
    matchesWithEvents: number;
    events: number;
  };
  reliability: QualityStatus;
  completeness: {
    missingPlayer: number;
    missingPeriod: number;
    missingLocation: number;
    missingOutcome: number;
    missingVideo: number;
    invalidValues: number;
  };
  video: {
    total: number;
    withVideo: number;
    withoutVideo: number;
    coveragePct: number | null;
  };
  /**
   * Can the ORDER of events be trusted? Sequence analysis reads events in
   * chronological order, so this reports which timing signal is actually
   * available — never assuming tagging order is match time.
   */
  ordering: OrderingQuality;
  matchRows: CoverageRow[];
  typeRows: CoverageRow[];
  spatial: SpatialRow[];
  outcomes: OutcomeFamilyRow[];
  shots: ShotAuditRow;
  findings: QualityFinding[];
  trusted: string[];
  notTrusted: string[];
  taggingPriorities: string[];
}
