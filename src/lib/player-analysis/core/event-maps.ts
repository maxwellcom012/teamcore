// Player Analysis — interactive event map catalogue (pure).
//
// One place that says "which events belong on which map, under which filter".
// Every predicate reads the SAME oriented, filtered AnalysisEvent rows the
// metric engine consumes (PlayerAnalysis.events), so a map can never disagree
// with the tables or the radar.
//
// De-duplication: pass-family rows fold onto their canonical action id exactly
// like metrics.ts does, so a pass that is simultaneously forward, progressive
// and into the final third is ONE canonical event that simply appears under
// each of those filters.

import {
  isFailureOutcome,
  isShotAttempt,
  isSuccessOutcome,
  isShotOnTarget,
  isGoalEvent,
  isShotBlocked,
  isShotOutcomeKnown,
} from "@/lib/matches/outcome-classification";
import {
  BOX_X,
  BOX_Y_MIN,
  BOX_Y_MAX,
  FINAL_THIRD_X,
  FORWARD_GAIN,
  isProgressivePass,
  canonicalId,
} from "./metrics";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import type { AnalysisEvent } from "./types";

const PASS_TYPES = new Set(["pass", "pass_key", "cross", "through_ball", "long_ball"]);

const ok = (e: AnalysisEvent) => isSuccessOutcome(e);
const bad = (e: AnalysisEvent) => isFailureOutcome(e);

export const isPassEvent = (e: AnalysisEvent) => PASS_TYPES.has(e.event_type);

const hasEnd = (e: AnalysisEvent) => e.x_end != null && e.y_end != null;

const isForward = (e: AnalysisEvent) =>
  hasEnd(e) && (e.x_end as number) > (e.x_start ?? 0) + FORWARD_GAIN;

const isProgressive = (e: AnalysisEvent) =>
  ok(e) && hasEnd(e) && e.x_start != null && isProgressivePass(e.x_start, e.y_start, e.x_end as number, e.y_end);

const intoFinalThird = (e: AnalysisEvent) => hasEnd(e) && (e.x_end as number) >= FINAL_THIRD_X;

const inBox = (x: number | null, y: number | null) =>
  x != null && y != null && x >= BOX_X && y >= BOX_Y_MIN && y <= BOX_Y_MAX;

// ---------------------------------------------------------------------------

export type MapMarkerKind = "arrow" | "point";

export interface EventMapFilter {
  id: string;
  label: string;
  match: (e: AnalysisEvent) => boolean;
}

export interface EventMapDefinition {
  id: string;
  label: string;
  group: "passing" | "shooting" | "defensive" | "attacking" | "duels" | "security";
  kind: MapMarkerKind;
  /** Every event the map can ever draw (before the active filter). */
  base: (e: AnalysisEvent) => boolean;
  filters: EventMapFilter[];
  /** Passes fold onto the canonical action so attributes never double count. */
  dedupe?: boolean;
  /** Shot-family rows collapse to one row per attempt (canonical resolution),
   *  so a goal tagged alongside its shot is one shot, exactly like the match
   *  Visualization Center and the shooting metrics. */
  resolveShots?: boolean;

  description?: string;
}


const ALL: EventMapFilter = { id: "all", label: "All", match: () => true };

export const EVENT_MAPS: EventMapDefinition[] = [
  {
    id: "passing",
    label: "Passing Map",
    group: "passing",
    kind: "arrow",
    dedupe: true,
    base: isPassEvent,
    description: "Pass-family actions with start, end and outcome.",
    filters: [
      { id: "all", label: "All Passes", match: () => true },
      { id: "successful", label: "Successful", match: ok },
      { id: "unsuccessful", label: "Unsuccessful", match: bad },
      { id: "progressive", label: "Progressive", match: isProgressive },
      { id: "forward", label: "Forward", match: isForward },
      { id: "final_third", label: "Final Third", match: intoFinalThird },
      { id: "key", label: "Key Passes", match: (e) => e.event_type === "pass_key" },
      { id: "through", label: "Through Balls", match: (e) => e.event_type === "through_ball" },
      { id: "cross", label: "Crosses", match: (e) => e.event_type === "cross" },
      { id: "long", label: "Long Balls", match: (e) => e.event_type === "long_ball" },
    ],
  },
  {
    id: "shots",
    label: "Shot Map",
    group: "shooting",
    kind: "point",
    base: (e) => isShotAttempt(e),
    resolveShots: true,
    description: "Shot locations by recorded result. xG-ready.",

    filters: [
      { id: "all", label: "All Shots", match: () => true },
      { id: "goals", label: "Goals", match: (e) => isGoalEvent(e) },
      { id: "on_target", label: "On Target", match: (e) => isShotOnTarget(e) },
      {
        id: "off_target",
        label: "Off Target",
        match: (e) => isShotOutcomeKnown(e) && !isShotOnTarget(e) && !isShotBlocked(e),
      },
      { id: "blocked", label: "Blocked", match: (e) => isShotBlocked(e) },
    ],
  },
  {
    id: "defensive",
    label: "Defensive Actions",
    group: "defensive",
    kind: "point",
    base: (e) =>
      ["tackle", "interception", "clearance", "block", "duel", "aerial_duel", "turnover_won"].includes(
        e.event_type,
      ),
    description: "Where the player defended, and in which tactical zone.",
    filters: [
      ALL,
      { id: "tackles", label: "Tackles", match: (e) => e.event_type === "tackle" },
      {
        id: "tackles_ok",
        label: "Successful Tackles",
        match: (e) => e.event_type === "tackle" && ok(e),
      },
      { id: "interceptions", label: "Interceptions", match: (e) => e.event_type === "interception" },
      { id: "clearances", label: "Clearances", match: (e) => e.event_type === "clearance" },
      { id: "blocks", label: "Blocks", match: (e) => e.event_type === "block" },
      {
        id: "possession_won",
        label: "Possession Won",
        match: (e) =>
          e.event_type === "turnover_won" ||
          (e.event_type === "interception") ||
          (e.event_type === "tackle" && ok(e)),
      },
      { id: "turnovers_won", label: "Turnovers Won", match: (e) => e.event_type === "turnover_won" },
    ],
  },
  {
    id: "attacking",
    label: "Dribbles & Attacking",
    group: "attacking",
    kind: "arrow",
    base: (e) =>
      e.event_type === "dribble" ||
      e.event_type === "assist" ||
      isPassEvent(e) ||
      isShotAttempt(e),
    description: "Carries, final-third entries and box touches.",
    filters: [
      { id: "dribbles", label: "Dribbles", match: (e) => e.event_type === "dribble" },
      {
        id: "dribbles_ok",
        label: "Successful Dribbles",
        match: (e) => e.event_type === "dribble" && ok(e),
      },
      {
        id: "dribbles_bad",
        label: "Unsuccessful Dribbles",
        match: (e) => e.event_type === "dribble" && bad(e),
      },
      { id: "assists", label: "Assists", match: (e) => e.event_type === "assist" },
      {
        id: "final_third_entries",
        label: "Final Third Entries",
        match: (e) =>
          hasEnd(e) &&
          (e.x_start ?? 0) < FINAL_THIRD_X &&
          (e.x_end as number) >= FINAL_THIRD_X &&
          (e.event_type === "dribble" || isPassEvent(e)),
      },
      {
        id: "box_touches",
        label: "Box Touches",
        match: (e) =>
          inBox(e.x_end ?? e.x_start, e.y_end ?? e.y_start) &&
          (e.event_type === "dribble" || isPassEvent(e) || isShotAttempt(e)),
      },
    ],
  },
  {
    id: "duels",
    label: "Duels",
    group: "duels",
    kind: "point",
    base: (e) => e.event_type === "duel" || e.event_type === "aerial_duel",
    description: "Contested actions, split by aerial and ground duels.",
    filters: [
      { id: "all", label: "All Duels", match: () => true },
      { id: "aerial", label: "Aerial Duels", match: (e) => e.event_type === "aerial_duel" },
      { id: "ground", label: "Ground Duels", match: (e) => e.event_type === "duel" },
      { id: "won", label: "Duels Won", match: ok },
      { id: "lost", label: "Duels Lost", match: bad },
    ],
  },
  {
    id: "security",
    label: "Ball Security",
    group: "security",
    kind: "point",
    base: (e) => e.event_type === "turnover_won" || e.event_type === "turnover_lost",
    description: "Where possession was won back and where it was given away.",
    filters: [
      { id: "all", label: "All Turnovers", match: () => true },
      { id: "won", label: "Turnovers Won", match: (e) => e.event_type === "turnover_won" },
      { id: "lost", label: "Turnovers Lost", match: (e) => e.event_type === "turnover_lost" },
    ],
  },
];


export function eventMapById(id: string): EventMapDefinition | undefined {
  return EVENT_MAPS.find((m) => m.id === id);
}

/** Canonical, filtered event list for one map + filter. Pure and stable. */
export function selectMapEvents(
  events: readonly AnalysisEvent[],
  def: EventMapDefinition,
  filterId: string,
): AnalysisEvent[] {
  const filter = def.filters.find((f) => f.id === filterId) ?? def.filters[0]!;
  // Shot resolution happens BEFORE the active filter, so folding a goal row
  // onto its shot cannot depend on which chip is selected.
  const source = def.resolveShots
    ? resolveShotAttempts(events.filter((e) => def.base(e)))
    : events;
  const matched = source.filter((e) => def.base(e) && filter.match(e));
  const positioned = matched.filter((e) => e.x_start != null && e.y_start != null);
  if (!def.dedupe) return positioned;

  const byId = new Map<string, AnalysisEvent>();
  for (const e of positioned) {
    const key = canonicalId(e);
    const kept = byId.get(key);
    if (!kept) byId.set(key, e);
    else if (!ok(kept) && !bad(kept) && (ok(e) || bad(e))) byId.set(key, e);
  }
  return [...byId.values()];
}

/** Human-readable attributes of one event, used in tooltips and the side card. */
export function eventAttributes(e: AnalysisEvent): string[] {
  const out: string[] = [];
  if (isPassEvent(e)) {
    if (e.event_type === "pass_key") out.push("Key pass");
    if (e.event_type === "cross") out.push("Cross");
    if (e.event_type === "through_ball") out.push("Through ball");
    if (e.event_type === "long_ball") out.push("Long ball");
    if (isForward(e)) out.push("Forward");
    if (isProgressive(e)) out.push("Progressive");
    if (intoFinalThird(e)) out.push("Into final third");
  }
  if (isShotAttempt(e)) {
    if (isGoalEvent(e)) out.push("Goal");
    else if (isShotBlocked(e)) out.push("Blocked");
    else if (isShotOnTarget(e)) out.push("On target");
    else if (isShotOutcomeKnown(e)) out.push("Off target");
    else out.push("Result not recorded");
  }
  if (inBox(e.x_end ?? e.x_start, e.y_end ?? e.y_start)) out.push("Inside box");
  return out;
}

/**
 * Compact tactical zone label for a pitch point (attacking left→right).
 * Presentation helper only — no metric uses it.
 */
export function pitchZoneLabel(x: number | null, y: number | null): string | null {
  if (x == null || y == null) return null;
  const third = x < 100 / 3 ? "Def third" : x < 200 / 3 ? "Mid third" : "Final third";
  const lane = y < 100 / 3 ? "left" : y < 200 / 3 ? "centre" : "right";
  return `${third} · ${lane}`;
}

/** Pitch distance in metres (105 × 68), when both ends are known. */
export function eventDistanceM(e: AnalysisEvent): number | null {
  if (e.x_start == null || e.y_start == null || e.x_end == null || e.y_end == null) return null;
  const dx = ((e.x_end - e.x_start) / 100) * 105;
  const dy = ((e.y_end - e.y_start) / 100) * 68;
  return Math.round(Math.sqrt(dx * dx + dy * dy) * 10) / 10;
}
