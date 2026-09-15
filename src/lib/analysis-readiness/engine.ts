// Analysis Readiness engine — pure functions over stored events.
//
// Requirement sets come from the same shared modules the analysis screens use,
// so readiness measures the tagging the metrics actually need — not a separate
// opinion about what "complete" means.

import { isPassEvent } from "@/lib/matches/action-taxonomy";
import {
  isShotAttempt,
  isSuccessOutcome,
  classifyOutcome,
} from "@/lib/matches/outcome-classification";
import {
  LOCATION_REQUIRED_TYPES,
  PLAYER_REQUIRED_TYPES,
} from "@/lib/matches/event-validation";
import { FAMILY_SPECS } from "@/lib/player-analysis/core/taxonomy";
import { metricConfidence, weakestConfidence } from "@/lib/metric-confidence";
import { ANALYSIS_VERSION } from "@/lib/analysis-version";
import type {
  MatchReadiness,
  ReadinessDimension,
  ReadinessDimensionKey,
  ReadinessEvent,
  ReadinessOverview,
  ReadinessScore,
} from "./types";

const OUTCOME_EXPECTED_TYPES = new Set<string>(
  Object.values(FAMILY_SPECS).flatMap((s) => s.types),
);

/** Attempts whose analysis (xG, finishing) depends on how the ball was struck. */
export const BODY_PART_REQUIRED_TYPES = new Set(["shot", "goal", "penalty"]);
/** Attempts that must say whether they came from open play or a set piece. */
export const SET_PIECE_REQUIRED_TYPES = new Set(["shot", "goal"]);

type Spec = {
  key: ReadinessDimensionKey;
  label: string;
  gates: string;
  weight: number;
  /** Does this row need the field? */
  expects: (e: ReadinessEvent) => boolean;
  /** Does the row carry it? */
  present: (e: ReadinessEvent) => boolean;
  minSampleForHigh?: number;
  minSampleForMedium?: number;
};

const filled = (v: string | null | undefined) => !!v && v.trim() !== "";

export const READINESS_SPECS: Spec[] = [
  {
    key: "tagging",
    label: "Tagging completeness",
    gates: "Player-level analysis, minutes and radars",
    weight: 20,
    expects: (e) => PLAYER_REQUIRED_TYPES.has(e.event_type),
    present: (e) => !!e.player_id,
  },
  {
    key: "coordinates",
    label: "Coordinate completeness",
    gates: "Maps, heatmaps, zones and xG",
    weight: 20,
    expects: (e) => LOCATION_REQUIRED_TYPES.has(e.event_type),
    present: (e) => e.x_start != null && e.y_start != null,
  },
  {
    key: "outcomes",
    label: "Outcome completeness",
    gates: "Success rates, accuracy and conversion",
    weight: 20,
    expects: (e) => OUTCOME_EXPECTED_TYPES.has(e.event_type),
    present: (e) => filled(e.outcome) && classifyOutcome(e.event_type, e.outcome!).known,
  },
  {
    key: "receivers",
    label: "Receiver completeness",
    gates: "Pass networks, pass matrix and sequences",
    weight: 15,
    expects: (e) => isPassEvent(e) && isSuccessOutcome(e),
    present: (e) => !!e.related_player_id,
  },
  {
    key: "video",
    label: "Video coverage",
    gates: "Clip review, playlists and exports",
    weight: 10,
    expects: () => true,
    present: (e) => e.video_start_ms != null,
  },
  {
    key: "body_part",
    label: "Shot body part",
    gates: "xG detail and finishing profiles",
    weight: 10,
    expects: (e) => BODY_PART_REQUIRED_TYPES.has(e.event_type) && isShotAttempt(e),
    present: (e) => filled(e.body_part),
    minSampleForHigh: 15,
    minSampleForMedium: 5,
  },
  {
    key: "set_piece",
    label: "Set-piece origin",
    gates: "Set-piece analysis and open-play xG split",
    weight: 5,
    expects: (e) => SET_PIECE_REQUIRED_TYPES.has(e.event_type),
    present: (e) => filled(e.set_piece),
    minSampleForHigh: 15,
    minSampleForMedium: 5,
  },
];

function buildDimension(spec: Spec, events: readonly ReadinessEvent[]): ReadinessDimension {
  let expected = 0;
  let present = 0;
  for (const e of events) {
    if (!spec.expects(e)) continue;
    expected += 1;
    if (spec.present(e)) present += 1;
  }
  const pct = expected > 0 ? (present / expected) * 100 : null;
  const verdict = metricConfidence({
    completenessPct: pct,
    sample: expected,
    minSampleForHigh: spec.minSampleForHigh,
    minSampleForMedium: spec.minSampleForMedium,
  });
  return {
    key: spec.key,
    label: spec.label,
    gates: spec.gates,
    expected,
    present,
    pct,
    confidence: verdict.level,
    reason: expected === 0 ? "Nothing tagged that needs this yet" : verdict.reason,
    weight: spec.weight,
  };
}

export function computeReadiness(events: readonly ReadinessEvent[]): ReadinessScore {
  const dimensions = READINESS_SPECS.map((s) => buildDimension(s, events));
  const applicable = dimensions.filter((d) => d.expected > 0 && d.pct != null);

  const totalWeight = applicable.reduce((a, d) => a + d.weight, 0);
  const overallPct =
    totalWeight > 0
      ? applicable.reduce((a, d) => a + (d.pct ?? 0) * d.weight, 0) / totalWeight
      : null;

  const matches = new Set(events.map((e) => e.match_id)).size;

  const gaps = applicable
    .filter((d) => (d.pct ?? 100) < 90)
    .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))
    .map(
      (d) =>
        `${d.label}: ${(d.pct ?? 0).toFixed(0)}% (${d.expected - d.present} of ${d.expected} actions missing) — limits ${d.gates.toLowerCase()}`,
    );

  const confidence = applicable.length
    ? weakestConfidence(
        applicable
          // Video is a review convenience, not an analytical input, so it never
          // alone drags the confidence of the numbers down.
          .filter((d) => d.key !== "video")
          .map((d) => d.confidence),
      )
    : "low";

  return {
    events: events.length,
    matches,
    dimensions,
    overallPct,
    confidence,
    gaps,
    analysisVersion: ANALYSIS_VERSION,
  };
}

export interface ReadinessMatchInfo {
  id: string;
  label: string;
  kickoffAt: string | null;
}

export function computeReadinessOverview(
  matches: readonly ReadinessMatchInfo[],
  events: readonly ReadinessEvent[],
): ReadinessOverview {
  const byMatch = new Map<string, ReadinessEvent[]>();
  for (const e of events) {
    const arr = byMatch.get(e.match_id);
    if (arr) arr.push(e);
    else byMatch.set(e.match_id, [e]);
  }
  const rows: MatchReadiness[] = matches
    .filter((m) => (byMatch.get(m.id)?.length ?? 0) > 0)
    .map((m) => ({
      matchId: m.id,
      label: m.label,
      kickoffAt: m.kickoffAt,
      ...computeReadiness(byMatch.get(m.id) ?? []),
    }));
  return { team: computeReadiness(events), matches: rows };
}

/** Readiness bands used by the UI. Documented, not model-derived. */
export function readinessBand(pct: number | null): "ready" | "usable" | "incomplete" {
  if (pct == null) return "incomplete";
  if (pct >= 85) return "ready";
  if (pct >= 65) return "usable";
  return "incomplete";
}
