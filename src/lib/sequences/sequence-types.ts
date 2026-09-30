// Own-Team Sequence Engine — Phase 7.2
//
// Type contracts only. No logic, no I/O.
//
// A sequence is a complete analytical unit: a continuous period in which OUR
// team is in possession, from an explicit start to an explicit termination.
// Nothing here ever infers data that was not tagged: every field that cannot
// be derived from the persisted events is reported as null / "unavailable".

import type { SequenceOrderReport } from "./sequence-order";
import type { MatchPeriod, PeriodOrientationConfig, PitchThird, Point } from "@/lib/pitch-orientation";

/** Raw persisted event shape the engine reads. Read-only; never mutated. */
export interface SequenceInputEvent {
  id: string;
  match_id?: string | null;
  period: MatchPeriod;
  minute?: number | null;
  second?: number | null;
  tagged_at?: string | null;
  created_at?: string | null;
  event_type?: string | undefined;
  outcome?: string | null;
  player_id?: string | null;
  /** Tagged receiver / second player of the action, when the analyst set it. */
  related_player_id?: string | null;
  side?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  /** Absolute milliseconds from kickoff, when the tagging clock stored it. */
  clock_ms?: number | null;
  video_start_ms?: number | null;
  video_end_ms?: number | null;
  video_source_id?: string | null;
  parent_event_id?: string | null;
  deleted_at?: string | null;
}

// -- Reasons ---------------------------------------------------------------

export type SequenceStartReason =
  | "turnover_won"
  | "interception"
  | "tackle_won"
  | "save"
  | "claim"
  | "goal_kick"
  | "throw_in"
  | "corner_won"
  | "foul_won"
  /** Play was already in progress when the first tagged own action appeared. */
  | "unknown";

export type SequenceEndReason =
  | "turnover_lost"
  | "unsuccessful_action"
  | "shot"
  | "goal"
  | "penalty"
  | "offside"
  | "foul_committed"
  | "corner_conceded"
  | "period_end"
  /** A new own-team restart appeared with no tagged loss before it. */
  | "restart_by_us"
  /** A new own-team regain appeared with no tagged loss before it. */
  | "ambiguous_transition"
  /** Tagging stopped: a proven timing gap, explicitly NOT a loss of the ball. */
  | "possession_gap";

/**
 * How the possession actually changed hands. `clean` = an explicit tagged
 * boundary. `ambiguous` = the boundary was implied by the next own action.
 */
export type SequenceTransitionStatus = "clean" | "ambiguous" | "unknown";

export type SequenceType =
  | "build_up"
  | "gk_build_up"
  | "restart_build_up"
  | "midfield_progression"
  | "final_third_attack"
  | "direct_attack"
  | "transition_to_attack"
  | "regain_to_attack"
  | "long_possession"
  | "unclassified";

export type SequenceOutcome =
  | "goal"
  | "shot_on_target"
  | "shot"
  | "box_entry"
  | "final_third_entry"
  | "progression"
  | "retained"
  | "stopped"
  | "turnover"
  | "unsuccessful_final_action"
  | "offside"
  | "foul";

export type SequenceConfidence = "high" | "medium" | "low" | "insufficient_data";

export type SequenceVideoStatus = "available" | "incomplete" | "unavailable";

export type PitchChannel = "left" | "central" | "right";

// -- Metrics ---------------------------------------------------------------

export interface SequenceMetrics {
  totalEvents: number;
  /** Own on-ball actions (passes, dribbles, shots, restarts). */
  onBallActions: number;
  passes: number;
  completedPasses: number;
  unsuccessfulPasses: number;
  /** Pass attempts whose result was never tagged — never counted as either. */
  undecidedPasses: number;
  dribbles: number;
  progressiveActions: number;
  /** Number of forward third boundaries crossed inside the sequence. */
  thirdsEntered: number | null;
  finalThirdEntry: boolean | null;
  boxEntry: boolean | null;
  /** Channel the BOX entry travelled through. */
  entryChannel: PitchChannel | null;
  /** Channel the FINAL-THIRD entry travelled through. */
  finalThirdChannel: PitchChannel | null;
  /**
   * Furthest point reached along the attacking direction (0..100, own goal = 0).
   * In the engine's oriented frame the attacking axis is `y`, so this is the
   * maximum oriented `y` of the sequence. Spatial only — no timing assumption.
   */
  maxAttackingProgress: number | null;
  /**
   * Ground gained toward the opponent goal: `maxAttackingProgress - startY`,
   * clamped at 0. Normalized pitch-length units (0..100), never metres — a
   * comparable share of the pitch, not a physical distance.
   */
  progressionDistance: number | null;
  /**
   * Forward progress ÷ total travelled path (0..1). 1 = every action moved the
   * ball straight up the pitch, 0 = no net forward movement. Coordinates only.
   */
  verticality: number | null;
  /**
   * Own on-ball actions used to reach the final third for the first time.
   * null when the sequence never entered the final third (or has no spatial
   * data) — never reported as a large number to mean "did not get there".
   */
  actionsToFinalThird: number | null;
  /** Canonical shot attempts (a scored shot stays ONE attempt). */
  shots: number;
  shotsOnTarget: number;
  goals: number;
  startThird: PitchThird | null;
  endThird: PitchThird | null;
  startPoint: Point | null;
  endPoint: Point | null;
  /** true when at least one event in the sequence has no usable coordinates. */
  missingSpatialData: boolean;
  /** Duration in seconds, or null when the tagged clock is not reliable. */
  durationSeconds: number | null;
  timingReliable: boolean;
}

export interface SequenceVideoWindow {
  status: SequenceVideoStatus;
  startMs: number | null;
  endMs: number | null;
  sourceIds: string[];
  eventsWithTiming: number;
  totalEvents: number;
}

export interface SequenceConfidenceReport {
  level: SequenceConfidence;
  reasons: string[];
}

// -- The sequence ----------------------------------------------------------

export interface MatchSequence {
  sequence_id: string;
  match_id: string | null;
  period: MatchPeriod;
  index: number; // 1-based, per match
  start_event_id: string;
  end_event_id: string;
  start_time: { minute: number | null; second: number | null };
  end_time: { minute: number | null; second: number | null };
  start_reason: SequenceStartReason;
  /**
   * False when `start_reason === "unknown"`: the events inside the sequence are
   * genuine tagged data, but no tagged event explains how possession began.
   *
   * Convention every consumer (Team Profile, Player Profile, sequence maps,
   * playlists, reports) MUST follow: such sequences are NEVER dropped and NEVER
   * re-classified into a start-based type. They are reported separately as
   * "partial possessions", so start-based comparisons (build-up vs regain vs
   * restart) stay clean while totals still reflect everything that was tagged.
   */
  startKnown: boolean;
  end_reason: SequenceEndReason;
  transition_status: SequenceTransitionStatus;
  event_ids: string[];
  event_count: number;
  players_involved: string[];
  sequence_type: SequenceType;
  outcome: SequenceOutcome;
  metrics: SequenceMetrics;
  video: SequenceVideoWindow;
  confidence: SequenceConfidenceReport;
  /**
   * Which timing signal actually carried the order of this sequence's events
   * (Phase 7.6). Never used to drop a sequence — only to report honestly.
   */
  order: SequenceOrderReport;
  /**
   * Tempo verdicts are withheld until per-event timing is trustworthy.
   * null means "not enough timing data" — never a guessed boolean.
   */
  fast_attack: boolean | null;
}

export interface ReconstructSequencesInput {
  events: readonly SequenceInputEvent[];
  orientation: PeriodOrientationConfig;
  /** Which `side` value marks our own team. Defaults to "own". */
  ownSide?: string;
}

export interface SequenceReconstructionResult {
  sequences: MatchSequence[];
  /** Events skipped because they never belonged to an own possession. */
  ignoredEventIds: string[];
}

// -- Reusable filter model ------------------------------------------------

export interface SequenceFilter {
  matchIds?: readonly string[];
  periods?: readonly MatchPeriod[];
  startThirds?: readonly PitchThird[];
  startReasons?: readonly SequenceStartReason[];
  endReasons?: readonly SequenceEndReason[];
  types?: readonly SequenceType[];
  outcomes?: readonly SequenceOutcome[];
  finalThirdEntry?: boolean;
  boxEntry?: boolean;
  withShot?: boolean;
  withGoal?: boolean;
  playerIds?: readonly string[];
  /** "any" = appears anywhere, "starter" = started it, "finisher" = ended it. */
  playerInvolvement?: "any" | "starter" | "finisher";
  restartOnly?: boolean;
  regainOnly?: boolean;
  videoAvailable?: boolean;
  confidences?: readonly SequenceConfidence[];
  minEvents?: number;
  /** Minimum tagged pass attempts inside the sequence. */
  minPasses?: number;
  /** Video availability classes to keep (available / incomplete / unavailable). */
  videoStatuses?: readonly SequenceVideoStatus[];
  /** Keep only sequences whose final-third entry used one of these channels. */
  finalThirdChannels?: readonly PitchChannel[];
  /** Keep only sequences whose box entry used one of these channels. */
  boxChannels?: readonly PitchChannel[];
}
