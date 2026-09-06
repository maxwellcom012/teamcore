// Conceded goal — own-team perspective model.
//
// We never analyse the opponent as a team. A conceded goal is therefore
// described as OUR defensive failure: how the danger arrived, which lane it
// came through, and which of our players were in the moment (soft attribution
// only — it never feeds negative numbers into a player's own statistics).
//
// Storage: `match_events` row with event_type = 'conceded_goal',
// side = 'opponent', outcome = 'neutral',
// (x_start, y_start) = origin point, (x_end, y_end) = shot point, and this
// structured context in the existing `metadata` jsonb column.

export type ConcessionCause =
  | "build_up_against"
  | "our_turnover"
  | "counter"
  | "set_piece"
  | "penalty"
  | "individual_error";

export interface ConcessionCauseDef {
  key: ConcessionCause;
  label: string;
  short: string;
  color: string;
  description: string;
}

export const CONCESSION_CAUSES: readonly ConcessionCauseDef[] = [
  {
    key: "build_up_against",
    label: "Build-up against us",
    short: "Build-up",
    color: "#3b82f6",
    description: "They progressed through our block in a settled phase.",
  },
  {
    key: "our_turnover",
    label: "Our turnover / lost ball",
    short: "Turnover",
    color: "#ef4444",
    description: "We lost the ball and were punished directly.",
  },
  {
    key: "counter",
    label: "Counter after our attack",
    short: "Counter",
    color: "#f97316",
    description: "Our attack broke down and we were exposed in transition.",
  },
  {
    key: "set_piece",
    label: "Set piece against us",
    short: "Set piece",
    color: "#84cc16",
    description: "Corner, free kick or throw against us.",
  },
  {
    key: "penalty",
    label: "Penalty",
    short: "Penalty",
    color: "#eab308",
    description: "Conceded from the spot.",
  },
  {
    key: "individual_error",
    label: "Individual error",
    short: "Error",
    color: "#a855f7",
    description: "A single mistake decided the goal.",
  },
];

export const CONCESSION_CAUSE_MAP: Record<string, ConcessionCauseDef> = Object.fromEntries(
  CONCESSION_CAUSES.map((c) => [c.key, c]),
);

export const DEFAULT_CONCESSION_CAUSE: ConcessionCause = "build_up_against";

export interface ConcededGoalMeta {
  cause: ConcessionCause;
  /** Vertical lane the danger came through (derived from the origin point). */
  channel: string | null;
  /** Our player who lost the ball (optional, soft attribution). */
  lostById: string | null;
  /** Our last defender in the moment (optional). */
  lastDefenderId: string | null;
  /** Our goalkeeper (optional). */
  goalkeeperId: string | null;
  note: string | null;
}

export const EMPTY_CONCEDED_META: ConcededGoalMeta = {
  cause: DEFAULT_CONCESSION_CAUSE,
  channel: null,
  lostById: null,
  lastDefenderId: null,
  goalkeeperId: null,
  note: null,
};

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

/** Tolerant reader — old rows or hand-inserted rows may miss fields. */
export function readConcededMeta(metadata: unknown): ConcededGoalMeta {
  const m = (metadata ?? {}) as Record<string, unknown>;
  const rawCause = str(m.cause);
  return {
    cause:
      rawCause && CONCESSION_CAUSE_MAP[rawCause]
        ? (rawCause as ConcessionCause)
        : DEFAULT_CONCESSION_CAUSE,
    channel: str(m.channel),
    lostById: str(m.lost_by),
    lastDefenderId: str(m.last_defender),
    goalkeeperId: str(m.goalkeeper),
    note: str(m.note),
  };
}

/** Writer — keeps the jsonb keys snake_case like the rest of the schema. */
export function writeConcededMeta(meta: ConcededGoalMeta): Record<string, unknown> {
  return {
    cause: meta.cause,
    channel: meta.channel,
    lost_by: meta.lostById,
    last_defender: meta.lastDefenderId,
    goalkeeper: meta.goalkeeperId,
    note: meta.note,
  };
}

export function causeLabel(cause: string | null | undefined): string {
  return cause ? (CONCESSION_CAUSE_MAP[cause]?.label ?? cause) : "Unknown";
}

export function causeColor(cause: string | null | undefined): string {
  return (cause && CONCESSION_CAUSE_MAP[cause]?.color) || "#94a3b8";
}

export const CONCEDED_GOAL_TYPE = "conceded_goal";

/**
 * Cause exactly as tagged — `null` when the row carries no tagged cause.
 * Analysis surfaces use this instead of `readConcededMeta().cause` so an
 * untagged goal is reported as untagged rather than inferred.
 */
export function readTaggedCause(metadata: unknown): ConcessionCause | null {
  const raw = str((metadata as Record<string, unknown> | null | undefined)?.cause);
  return raw && CONCEDED_GOAL_TYPE && CONCESSION_CAUSE_MAP[raw] ? (raw as ConcessionCause) : null;
}

/** Scorer name only when it was actually tagged with the goal. Never inferred. */
export function readConcededScorer(metadata: unknown): string | null {
  const m = (metadata ?? {}) as Record<string, unknown>;
  return str(m.scorer) ?? str(m.scorer_name) ?? null;
}
