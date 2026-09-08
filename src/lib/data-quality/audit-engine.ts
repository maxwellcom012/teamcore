// Data Quality Audit engine — pure functions over the persisted dataset.
//
// Every number below is counted from the rows the database actually holds.
// Nothing is written, deleted, re-tagged or inferred: this module only
// describes what the tagging has (and has not) recorded, and what each gap
// means for the analysis built on top of it.
//
// Success/failure meaning comes from the single shared classification layer
// (lib/matches/outcome-classification), and shooting attempts come from the
// single shared resolver (lib/matches/shot-resolution), so the audit reports
// exactly the numbers the analytical screens use.

import {
  classifyOutcome,
  isFailureOutcome,
  isGoalEvent,
  isShotAttempt,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import {
  LOCATION_REQUIRED_TYPES,
  PLAYER_REQUIRED_TYPES,
} from "@/lib/matches/event-validation";
import { duplicateShotRows, resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { FAMILY_SPECS } from "@/lib/player-analysis/core/taxonomy";
import type {
  CoverageCounts,
  CoverageRow,
  DataQualityAudit,
  DataQualityDataset,
  OutcomeFamilyRow,
  QualityEventRow,
  QualityFinding,
  OrderingQuality,
  QualityStatus,
  ShotAuditRow,
  SpatialRow,
} from "./types";

// ---------------------------------------------------------------------------
// Documented thresholds. Never AI-derived.
// ---------------------------------------------------------------------------

/** Below this share of tagged values a coverage row is called critical. */
export const CRITICAL_COVERAGE = 0.5;
/** Below this share a coverage row needs attention. */
export const ATTENTION_COVERAGE = 0.85;
/** Rows smaller than this are reported but never used to judge the dataset. */
export const MIN_ROWS_FOR_STATUS = 5;

export const pct = (part: number, total: number): number | null =>
  total > 0 ? (part / total) * 100 : null;

const hasStart = (e: QualityEventRow) => e.x_start != null && e.y_start != null;
const hasEnd = (e: QualityEventRow) => e.x_end != null && e.y_end != null;
const hasVideo = (e: QualityEventRow) => e.video_start_ms != null;
const hasPeriod = (e: QualityEventRow) => !!e.period;

/** An event carries a result only when that result has a defined meaning. */
const hasOutcome = (e: QualityEventRow) =>
  !!e.outcome && classifyOutcome(e.event_type, e.outcome).known;

/** Location/player only count against an event family that needs them. */
const locationExpected = (e: QualityEventRow) => LOCATION_REQUIRED_TYPES.has(e.event_type);
const playerExpected = (e: QualityEventRow) => PLAYER_REQUIRED_TYPES.has(e.event_type);
/** Outcome is expected wherever the taxonomy defines outcome families. */
const OUTCOME_EXPECTED_TYPES = new Set<string>(
  Object.values(FAMILY_SPECS).flatMap((s) => s.types),
);
const outcomeExpected = (e: QualityEventRow) => OUTCOME_EXPECTED_TYPES.has(e.event_type);

function countCoverage(events: QualityEventRow[]): CoverageCounts {
  const c: CoverageCounts = {
    total: events.length,
    withLocation: 0,
    withOutcome: 0,
    withVideo: 0,
    withPlayer: 0,
    withPeriod: 0,
  };
  for (const e of events) {
    if (hasStart(e)) c.withLocation++;
    if (hasOutcome(e)) c.withOutcome++;
    if (hasVideo(e)) c.withVideo++;
    if (e.player_id) c.withPlayer++;
    if (hasPeriod(e)) c.withPeriod++;
  }
  return c;
}

function statusFromShares(shares: Array<number | null>, total: number): QualityStatus {
  if (total < MIN_ROWS_FOR_STATUS) return "needs_attention";
  const known = shares.filter((s): s is number => s != null);
  if (known.length === 0) return "needs_attention";
  const worst = Math.min(...known);
  if (worst < CRITICAL_COVERAGE * 100) return "critical";
  if (worst < ATTENTION_COVERAGE * 100) return "needs_attention";
  return "reliable";
}

function coverageRow(key: string, label: string, events: QualityEventRow[]): CoverageRow {
  const c = countCoverage(events);
  const locationPct = pct(c.withLocation, c.total);
  const outcomePct = pct(c.withOutcome, c.total);
  const videoPct = pct(c.withVideo, c.total);
  const playerPct = pct(c.withPlayer, c.total);
  const periodPct = pct(c.withPeriod, c.total);
  return {
    key,
    label,
    ...c,
    locationPct,
    outcomePct,
    videoPct,
    playerPct,
    periodPct,
    // Video is graded separately in its own section: a match tagged without
    // video is incomplete for review, not analytically wrong.
    status: statusFromShares([locationPct, outcomePct, playerPct, periodPct], c.total),
  };
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

export function buildSpatialRows(events: QualityEventRow[]): SpatialRow[] {
  const byType = new Map<string, QualityEventRow[]>();
  for (const e of events) {
    const arr = byType.get(e.event_type);
    if (arr) arr.push(e);
    else byType.set(e.event_type, [e]);
  }
  return [...byType.entries()]
    .map(([eventType, rows]) => ({
      eventType,
      total: rows.length,
      withStart: rows.filter(hasStart).length,
      withEnd: rows.filter(hasEnd).length,
      startPct: pct(rows.filter(hasStart).length, rows.length),
      locationMatters: LOCATION_REQUIRED_TYPES.has(eventType),
    }))
    .sort((a, b) => b.total - a.total);
}

export function buildOutcomeRows(events: QualityEventRow[]): OutcomeFamilyRow[] {
  const rows: OutcomeFamilyRow[] = [];
  for (const [family, spec] of Object.entries(FAMILY_SPECS)) {
    const set = new Set(spec.types);
    const rowsOfFamily = events.filter((e) => set.has(e.event_type));
    let successful = 0;
    let unsuccessful = 0;
    let untagged = 0;
    for (const e of rowsOfFamily) {
      if (isSuccessOutcome(e)) successful++;
      else if (isFailureOutcome(e)) unsuccessful++;
      else untagged++;
    }
    const attempts = rowsOfFamily.length;
    const decided = successful + unsuccessful;
    let reliability: OutcomeFamilyRow["reliability"] = "reliable";
    let reason: string | undefined;
    if (attempts === 0) {
      reliability = "unavailable";
      reason = "no attempts recorded in this dataset";
    } else if (spec.mode === "outcome" && unsuccessful === 0 && attempts >= 8) {
      reliability = "unreliable";
      reason = `no unsuccessful ${family} results exist anywhere in the dataset — its percentages cannot be trusted`;
    } else if (decided / attempts < 0.6) {
      reliability = "unreliable";
      reason = `${Math.round((1 - decided / attempts) * 100)}% of ${family} events carry no usable result`;
    }
    rows.push({
      family,
      attempts,
      successful,
      unsuccessful,
      neutralOrUntagged: untagged,
      completenessPct: pct(decided, attempts),
      reliability,
      reason,
    });
  }
  return rows.sort((a, b) => b.attempts - a.attempts);
}

export function buildShotAudit(events: QualityEventRow[]): ShotAuditRow {
  const shotRows = events.filter(isShotAttempt);
  const resolved = resolveShotAttempts(shotRows);
  const duplicates = duplicateShotRows(shotRows);
  const goalRows = shotRows.filter((e) => e.event_type === "goal");
  return {
    totalShotRows: shotRows.length,
    resolvedAttempts: resolved.length,
    duplicateRows: duplicates.length,
    goalsLinkedToShots: resolved.filter(isGoalEvent).length,
    standaloneGoals: goalRows.length - duplicates.length,
    withoutOutcome: resolved.filter((e) => e.event_type !== "goal" && !hasOutcome(e)).length,
    withoutLocation: resolved.filter((e) => !hasStart(e)).length,
    withoutPlayer: resolved.filter((e) => !e.player_id).length,
    withoutPeriod: resolved.filter((e) => !hasPeriod(e)).length,
    withoutVideo: resolved.filter((e) => !hasVideo(e)).length,
    doubleCountingPrevented: resolved.length < shotRows.length || duplicates.length === 0,
  };
}

// ---------------------------------------------------------------------------
// Findings — each one names the analytical consequence of the gap.
// ---------------------------------------------------------------------------

const PRIORITY_ORDER: Record<QualityFinding["priority"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function buildFindings(
  events: QualityEventRow[],
  outcomes: OutcomeFamilyRow[],
  shots: ShotAuditRow,
  videoCoverage: number | null,
): QualityFinding[] {
  const out: QualityFinding[] = [];

  for (const f of outcomes) {
    if (f.reliability === "unreliable") {
      out.push({
        id: `outcome-${f.family}`,
        title: `${f.family} results are incompletely tagged`,
        priority: "critical",
        impact:
          "Any success rate built on this family can produce a wrong conclusion — a 100% figure may only mean failures were never recorded.",
        detail: f.reason ?? "",
        count: f.attempts,
      });
    }
  }

  if (shots.duplicateRows > 0) {
    out.push({
      id: "shot-duplicates",
      title: "Some goals were tagged as a separate shot row",
      priority: "high",
      impact:
        "Counted raw, these rows inflate Total Shots and Shot Accuracy. The shared shot resolver already collapses them, so the reported numbers stay correct.",
      detail: `${shots.duplicateRows} goal row(s) pair with an existing shot within 10 seconds and are counted once.`,
      count: shots.duplicateRows,
    });
  }

  if (shots.withoutOutcome > 0) {
    out.push({
      id: "shot-outcome",
      title: "Shots without a recorded result",
      priority: "critical",
      impact: "Shot accuracy cannot be trusted while a shot has no on/off target result.",
      detail: `${shots.withoutOutcome} of ${shots.resolvedAttempts} attempts have no verified result; they are excluded from the accuracy denominator rather than guessed.`,
      count: shots.withoutOutcome,
    });
  }

  if (shots.withoutLocation > 0) {
    out.push({
      id: "shot-location",
      title: "Shots without a pitch location",
      priority: "high",
      impact:
        "Those shots cannot appear on the shot map and carry no baseline xG, so shooting position analysis is partial.",
      detail: `${shots.withoutLocation} of ${shots.resolvedAttempts} attempts have no coordinates.`,
      count: shots.withoutLocation,
    });
  }

  const locationExpectedRows = events.filter(locationExpected);
  const missingLocation = locationExpectedRows.filter((e) => !hasStart(e)).length;
  if (missingLocation > 0) {
    out.push({
      id: "location",
      title: "Key events without a pitch location",
      priority: missingLocation / Math.max(locationExpectedRows.length, 1) > 0.2 ? "high" : "medium",
      impact:
        "Maps cannot represent these events, so zone, channel and territory analysis under-reports them.",
      detail: `${missingLocation} of ${locationExpectedRows.length} location-dependent events have no coordinates.`,
      count: missingLocation,
    });
  }

  const playerExpectedRows = events.filter(playerExpected);
  const missingPlayer = playerExpectedRows.filter((e) => !e.player_id).length;
  if (missingPlayer > 0) {
    out.push({
      id: "player",
      title: "Player actions with no player recorded",
      priority: "high",
      impact:
        "These actions exist in team totals but cannot reach any individual player, so per-player numbers are understated.",
      detail: `${missingPlayer} of ${playerExpectedRows.length} player actions have no player.`,
      count: missingPlayer,
    });
  }

  const missingPeriod = events.filter((e) => !hasPeriod(e)).length;
  if (missingPeriod > 0) {
    out.push({
      id: "period",
      title: "Events without a match period",
      priority: "medium",
      impact:
        "Half filters and attacking-direction correction depend on the period, so these events can sit on the wrong side of the pitch.",
      detail: `${missingPeriod} events have no period.`,
      count: missingPeriod,
    });
  }

  if (videoCoverage != null && videoCoverage < 50) {
    out.push({
      id: "video",
      title: "Most events cannot be opened as video",
      priority: videoCoverage < 10 ? "high" : "medium",
      impact:
        "Without a video timestamp an event cannot be reviewed as a clip, so playlists and clip-based coaching only cover part of the dataset.",
      detail: `${videoCoverage.toFixed(1)}% of events carry a video timestamp.`,
      count: events.filter((e) => !hasVideo(e)).length,
    });
  }

  const conceded = events.filter((e) => e.event_type === "conceded_goal").length;
  const opponentShots = events.filter(
    (e) => e.side === "opponent" && isShotAttempt(e),
  ).length;
  if (conceded + opponentShots < 10) {
    out.push({
      id: "concession",
      title: "Very little concession data is tagged",
      priority: "high",
      impact:
        "Defensive and concession analysis stays incomplete: causes are only ever read from the tag, never inferred.",
      detail: `${conceded} conceded-goal events and ${opponentShots} opponent shot events exist in the whole dataset.`,
      count: conceded + opponentShots,
    });
  }

  const unknown = events.filter((e) => !!e.outcome && !classifyOutcome(e.event_type, e.outcome).known)
    .length;
  if (unknown > 0) {
    out.push({
      id: "invalid",
      title: "Events with a result the taxonomy does not define",
      priority: "medium",
      impact:
        "These results are never guessed into success or failure, so they are excluded from percentages instead of biasing them.",
      detail: `${unknown} events carry a result value with no defined football meaning.`,
      count: unknown,
    });
  }

  return out.sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.count - a.count,
  );
}

// ---------------------------------------------------------------------------
// Whole audit
// ---------------------------------------------------------------------------

export function buildOrderingQuality(events: QualityEventRow[]): OrderingQuality {
  const total = events.length;
  const withVideo = events.filter((e) => e.video_start_ms != null).length;
  const withClock = events.filter((e) => e.minute != null).length;
  const counts = new Map<string, number>();
  for (const e of events) {
    const key = `${e.period ?? "?"}|${e.minute ?? "?"}|${e.second ?? "?"}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let eventsInSharedSlots = 0;
  for (const n of counts.values()) if (n > 1) eventsInSharedSlots += n;
  const sharedPct = total > 0 ? eventsInSharedSlots / total : null;
  const signal: OrderingQuality["signal"] =
    total === 0
      ? "tag_order"
      : withVideo === total
        ? "video"
        : withClock === 0
          ? "tag_order"
          : sharedPct != null && sharedPct >= 0.5
            ? "clock_coarse"
            : "clock";
  return {
    total,
    withVideo,
    withClock,
    distinctClockSlots: counts.size,
    eventsInSharedSlots,
    sharedSlotPct: sharedPct,
    signal,
  };
}

export function buildDataQualityAudit(dataset: DataQualityDataset): DataQualityAudit {
  const { matches, events } = dataset;

  const byMatch = new Map<string, QualityEventRow[]>();
  for (const e of events) {
    const arr = byMatch.get(e.match_id);
    if (arr) arr.push(e);
    else byMatch.set(e.match_id, [e]);
  }

  const matchRows = matches
    .slice()
    .sort((a, b) => (a.kickoff_at < b.kickoff_at ? 1 : -1))
    .map((m) => {
      const label = `${m.opponent_name ?? "Unknown opponent"} — ${m.kickoff_at.slice(0, 10)}`;
      return coverageRow(m.id, label, byMatch.get(m.id) ?? []);
    });

  const byType = new Map<string, QualityEventRow[]>();
  for (const e of events) {
    const arr = byType.get(e.event_type);
    if (arr) arr.push(e);
    else byType.set(e.event_type, [e]);
  }
  const typeRows = [...byType.entries()]
    .map(([t, rows]) => coverageRow(t, t, rows))
    .sort((a, b) => b.total - a.total);

  const withVideo = events.filter(hasVideo).length;
  const videoCoverage = pct(withVideo, events.length);

  const outcomes = buildOutcomeRows(events);
  const shots = buildShotAudit(events);
  const findings = buildFindings(events, outcomes, shots, videoCoverage);

  const reliability: QualityStatus = findings.some((f) => f.priority === "critical")
    ? "critical"
    : findings.some((f) => f.priority === "high")
      ? "needs_attention"
      : "reliable";

  const trusted: string[] = [];
  const notTrusted: string[] = [];
  const taggingPriorities: string[] = [];

  for (const f of outcomes) {
    if (f.attempts === 0) continue;
    if (f.reliability === "reliable")
      trusted.push(`${f.family} volume and success rate (${f.attempts} attempts recorded)`);
    else notTrusted.push(`${f.family} percentages — ${f.reason ?? "incomplete result tagging"}`);
  }
  if (shots.resolvedAttempts > 0)
    trusted.push(
      `Shot volume: ${shots.resolvedAttempts} attempts, ${shots.goalsLinkedToShots} scored, counted once each`,
    );
  if (shots.withoutOutcome > 0)
    notTrusted.push("Shot accuracy — some attempts have no on/off target result");
  if (videoCoverage != null && videoCoverage < 50)
    notTrusted.push("Video-based review of the full dataset — most events have no timestamp");

  const locationExpectedRows = events.filter(locationExpected);
  if (locationExpectedRows.some((e) => !hasStart(e)))
    taggingPriorities.push(
      "Always record a location for shots, goals, conceded goals, set pieces and defensive actions",
    );
  if (events.filter(outcomeExpected).some((e) => !hasOutcome(e)))
    taggingPriorities.push("Record the result on every pass, duel, dribble, tackle and shot");
  if (videoCoverage != null && videoCoverage < 95)
    taggingPriorities.push("Tag with the match video loaded so every event gets a video moment");
  if (events.filter(playerExpected).some((e) => !e.player_id))
    taggingPriorities.push("Attach the player to every individual action");
  const concessionRows = events.filter(
    (e) => e.event_type === "conceded_goal" || (e.side === "opponent" && isShotAttempt(e)),
  ).length;
  if (concessionRows < 10)
    taggingPriorities.push(
      "Tag opponent shots and conceded goals with their cause so concession analysis becomes usable",
    );

  return {
    dataset: {
      matches: matches.length,
      matchesWithEvents: [...byMatch.values()].filter((rows) => rows.length > 0).length,
      events: events.length,
    },
    reliability,
    completeness: {
      missingPlayer: events.filter(playerExpected).filter((e) => !e.player_id).length,
      missingPeriod: events.filter((e) => !hasPeriod(e)).length,
      missingLocation: locationExpectedRows.filter((e) => !hasStart(e)).length,
      missingOutcome: events.filter(outcomeExpected).filter((e) => !hasOutcome(e)).length,
      missingVideo: events.length - withVideo,
      invalidValues: events.filter(
        (e) => !!e.outcome && !classifyOutcome(e.event_type, e.outcome).known,
      ).length,
    },
    video: {
      total: events.length,
      withVideo,
      withoutVideo: events.length - withVideo,
      coveragePct: videoCoverage,
    },
    ordering: buildOrderingQuality(events),
    matchRows,
    typeRows,
    spatial: buildSpatialRows(events),
    outcomes,
    shots,
    findings,
    trusted,
    notTrusted,
    taggingPriorities,
  };
}
