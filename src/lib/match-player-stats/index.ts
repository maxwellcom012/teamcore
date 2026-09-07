// Per-player match statistics — presentation model for the Visualization
// Center "Players" board and the Match Report PDF.
//
// This module only COUNTS the already-tagged events it is given (the same
// direction-normalized, workspace-filtered array the maps draw). It owns no
// engine, no persistence, and no derived football model beyond the pitch
// geometry helpers the maps themselves use.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { touchInBox } from "@/components/matches/maps/map-engine/pitch-geometry";
import type { RadarInput, RadarSeries, RadarStat } from "@/lib/radar";
import {
  isGoalEvent,
  isShotAttempt,
  isShotOnTarget,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";

// ---------------------------------------------------------------- primitives

/** Events that are not a ball touch (used for the Touches counters). */
const NON_TOUCH = new Set<string>([
  "foul_won",
  "offside",
  "substitution_in",
  "substitution_out",
  "possession_start",
  "possession_end",
  "note",
  "conceded_goal",
  "corner_won",
  "corner_conceded",
]);

// Success/failure and shot meaning always come from the shared engine, so the
// player board agrees with Team, Match and Player Analysis.

function isOwn(e: OverlayEvent): boolean {
  return e.side == null || e.side === "own";
}

export interface PlayerStatRow {
  id: string;
  label: string;
  attempted: number;
  /** Null when the metric has no success/failure notion (e.g. touches). */
  successful: number | null;
}

export interface PlayerStatGroup {
  id: string;
  title: string;
  rows: PlayerStatRow[];
}

interface MetricDef {
  id: string;
  label: string;
  group: "passing" | "attacking" | "defensive" | "involvement";
  /** Radar category (kept aligned with the radar templates). */
  category: "creation" | "attacking" | "defensive" | "participation";
  attempted: (e: OverlayEvent) => boolean;
  successful?: (e: OverlayEvent) => boolean;
}

const type = (t: string) => (e: OverlayEvent) => e.event_type === t;
const ok = (t: string) => (e: OverlayEvent) => e.event_type === t && isSuccessOutcome(e);

export const PLAYER_METRICS: MetricDef[] = [
  // -- Passing & creation ---------------------------------------------------
  {
    id: "passes",
    label: "Passes",
    group: "passing",
    category: "creation",
    attempted: (e) => e.event_type === "pass" || e.event_type === "pass_key",
    successful: (e) =>
      (e.event_type === "pass" || e.event_type === "pass_key") && isSuccessOutcome(e),
  },
  {
    id: "key_passes",
    label: "Key Passes",
    group: "passing",
    category: "creation",
    attempted: type("pass_key"),
    successful: ok("pass_key"),
  },
  {
    id: "crosses",
    label: "Crosses",
    group: "passing",
    category: "creation",
    attempted: type("cross"),
    successful: ok("cross"),
  },
  {
    id: "through_balls",
    label: "Through Balls",
    group: "passing",
    category: "creation",
    attempted: type("through_ball"),
    successful: ok("through_ball"),
  },
  {
    id: "long_balls",
    label: "Long Balls",
    group: "passing",
    category: "creation",
    attempted: type("long_ball"),
    successful: ok("long_ball"),
  },
  {
    id: "chances_created",
    label: "Chances Created",
    group: "passing",
    category: "creation",
    attempted: (e) => e.event_type === "chance_created",
  },
  {
    id: "assists",
    label: "Assists",
    group: "passing",
    category: "creation",
    attempted: type("assist"),
  },

  // -- Attacking ------------------------------------------------------------
  {
    id: "shots",
    label: "Shots",
    group: "attacking",
    category: "attacking",
    // Shot family via the shared definition; a goal is the result of a shot,
    // and duplicate goal+shot rows are collapsed before counting.
    attempted: (e) => isShotAttempt(e),
    successful: (e) => isShotOnTarget(e),
  },
  {
    id: "goals",
    label: "Goals",
    group: "attacking",
    category: "attacking",
    attempted: (e) => isShotAttempt(e) && isGoalEvent(e),
  },
  {
    id: "penalties",
    label: "Penalties",
    group: "attacking",
    category: "attacking",
    attempted: type("penalty"),
    successful: ok("penalty"),
  },
  {
    id: "dribbles",
    label: "Dribbles",
    group: "attacking",
    category: "attacking",
    attempted: type("dribble"),
    successful: ok("dribble"),
  },
  {
    id: "touches_in_box",
    label: "Touches in Box",
    group: "attacking",
    category: "attacking",
    attempted: (e) => !NON_TOUCH.has(e.event_type) && touchInBox(e),
  },

  // -- Defensive ------------------------------------------------------------
  {
    id: "tackles",
    label: "Tackles",
    group: "defensive",
    category: "defensive",
    attempted: type("tackle"),
    successful: ok("tackle"),
  },
  {
    id: "interceptions",
    label: "Interceptions",
    group: "defensive",
    category: "defensive",
    attempted: type("interception"),
  },
  {
    id: "clearances",
    label: "Clearances",
    group: "defensive",
    category: "defensive",
    attempted: type("clearance"),
  },
  {
    id: "blocks",
    label: "Blocks",
    group: "defensive",
    category: "defensive",
    attempted: type("block"),
  },
  {
    id: "duels",
    label: "Ground Duels",
    group: "defensive",
    category: "defensive",
    attempted: type("duel"),
    successful: ok("duel"),
  },
  {
    id: "aerial_duels",
    label: "Aerial Duels",
    group: "defensive",
    category: "defensive",
    attempted: type("aerial_duel"),
    successful: ok("aerial_duel"),
  },
  {
    id: "possession_won",
    label: "Possession Won",
    group: "defensive",
    category: "defensive",
    attempted: type("turnover_won"),
  },
  {
    id: "possession_lost",
    label: "Possession Lost",
    group: "defensive",
    category: "defensive",
    attempted: type("turnover_lost"),
  },
  {
    id: "fouls_committed",
    label: "Fouls Committed",
    group: "defensive",
    category: "defensive",
    attempted: type("foul_committed"),
  },
  {
    id: "fouls_won",
    label: "Fouls Won",
    group: "defensive",
    category: "defensive",
    attempted: type("foul_won"),
  },
  {
    id: "saves",
    label: "Saves",
    group: "defensive",
    category: "defensive",
    attempted: type("save"),
    successful: ok("save"),
  },

  // -- Involvement ----------------------------------------------------------
  {
    id: "touches",
    label: "Touches",
    group: "involvement",
    category: "participation",
    attempted: (e) => !NON_TOUCH.has(e.event_type),
  },
  {
    id: "set_pieces",
    label: "Set Pieces Taken",
    group: "involvement",
    category: "participation",
    attempted: (e) =>
      e.event_type === "corner_won" ||
      e.event_type === "throw_in" ||
      e.event_type === "goal_kick",
  },
];

const GROUP_TITLES: Record<MetricDef["group"], string> = {
  passing: "Passing & Creation",
  attacking: "Attacking",
  defensive: "Defensive",
  involvement: "Involvement",
};

const GROUP_ORDER: MetricDef["group"][] = [
  "passing",
  "attacking",
  "defensive",
  "involvement",
];

// ------------------------------------------------------------------ counting

/** Events of this match where the player is the primary actor (our side). */
export function eventsOfPlayer(
  events: readonly OverlayEvent[],
  playerId: string,
): OverlayEvent[] {
  return events.filter((e) => isOwn(e) && e.player_id === playerId);
}

export interface PlayerMetricValue {
  attempted: number;
  successful: number | null;
}

/**
 * Raw counts for every metric, keyed by metric id.
 *
 * Shot-family rows pass through the shared resolver first, so a goal that was
 * also tagged as a shot is one attempt (and still one goal) here exactly as it
 * is in Team and Player Analysis.
 */
export function countPlayerMetrics(
  playerEvents: readonly OverlayEvent[],
): Record<string, PlayerMetricValue> {
  const shotRows = playerEvents.filter(isShotAttempt);
  const resolvedShots = resolveShotAttempts(shotRows);
  const countable = [...playerEvents.filter((e) => !isShotAttempt(e)), ...resolvedShots];
  const out: Record<string, PlayerMetricValue> = {};
  for (const m of PLAYER_METRICS) {
    let attempted = 0;
    let successful = 0;
    for (const e of countable) {
      if (!m.attempted(e)) continue;
      attempted++;
      if (m.successful && m.successful(e)) successful++;
    }
    out[m.id] = { attempted, successful: m.successful ? successful : null };
  }
  return out;
}

/** Grouped tables for the numbers panel / PDF. Empty metrics are dropped. */
export function playerStatGroups(
  counts: Record<string, PlayerMetricValue>,
  opts?: { keepZeros?: boolean },
): PlayerStatGroup[] {
  const groups: PlayerStatGroup[] = [];
  for (const g of GROUP_ORDER) {
    const rows: PlayerStatRow[] = [];
    for (const m of PLAYER_METRICS) {
      if (m.group !== g) continue;
      const v = counts[m.id];
      if (!v) continue;
      if (!opts?.keepZeros && v.attempted === 0) continue;
      rows.push({
        id: m.id,
        label: m.label,
        attempted: v.attempted,
        successful: v.successful,
      });
    }
    if (rows.length > 0) groups.push({ id: g, title: GROUP_TITLES[g], rows });
  }
  return groups;
}

export function successPct(row: PlayerStatRow): string | null {
  if (row.successful == null || row.attempted === 0) return null;
  return `${Math.round((row.successful / row.attempted) * 100)}%`;
}

// -------------------------------------------------------------- squad roster

export interface MatchPlayerSummary {
  playerId: string;
  name: string;
  jerseyNumber: number | null;
  position: string | null;
  minutes: number | null;
  eventCount: number;
  counts: Record<string, PlayerMetricValue>;
}

export interface MinutesLookup {
  /** player_id → minutes played, from match_participations. */
  get(playerId: string): number | null;
}

/**
 * Every player of our team with at least one tagged event in the given
 * (already filtered) event array, sorted by involvement.
 */
export function summarizeMatchPlayers(
  events: readonly OverlayEvent[],
  roster: readonly RosterPlayer[],
  minutes?: ReadonlyMap<string, number | null>,
): MatchPlayerSummary[] {
  const byPlayer = new Map<string, OverlayEvent[]>();
  for (const e of events) {
    if (!isOwn(e) || !e.player_id) continue;
    const list = byPlayer.get(e.player_id);
    if (list) list.push(e);
    else byPlayer.set(e.player_id, [e]);
  }
  const rosterById = new Map(roster.map((r) => [r.id, r]));
  const out: MatchPlayerSummary[] = [];
  for (const [playerId, list] of byPlayer) {
    const p = rosterById.get(playerId);
    const counts = countPlayerMetrics(list);
    out.push({
      playerId,
      name: p?.full_name ?? "Unknown player",
      jerseyNumber: p?.jersey_number ?? null,
      position: p?.primary_position ?? null,
      minutes: minutes?.get(playerId) ?? null,
      eventCount: list.length,
      counts,
    });
  }
  out.sort((a, b) => b.eventCount - a.eventCount || a.name.localeCompare(b.name));
  return out;
}

// -------------------------------------------------------------------- radar

const RADAR_METRIC_IDS: readonly string[] = [
  // attacking
  "shots",
  "goals",
  "touches_in_box",
  "dribbles",
  // creation
  "passes",
  "key_passes",
  "crosses",
  "through_balls",
  "chances_created",
  "assists",
  // defensive
  "tackles",
  "interceptions",
  "clearances",
  "aerial_duels",
  "possession_won",
  // participation
  "touches",
];

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Per 90 needs real minutes. When the minutes played are unknown or zero we
 * return null — assuming a full 90 would silently understate every substitute
 * and invent a rate for a player who never came on.
 */
function per90(value: number, minutes: number | null): number | null {
  if (!minutes || minutes <= 0) return null;
  return round1((value / minutes) * 90);
}
/**
 * Radar input for one player in this match, with the squad's per-90 average
 * (same match, players with events) as the reference shape — so a 20-minute
 * substitute is not judged against a 90-minute starter.
 */
export function playerMatchRadarInput(
  player: MatchPlayerSummary,
  squad: readonly MatchPlayerSummary[],
): RadarInput {
  const stats: RadarStat[] = [];
  for (const id of RADAR_METRIC_IDS) {
    const def = PLAYER_METRICS.find((m) => m.id === id);
    if (!def) continue;
    stats.push({ id: def.id, label: def.label, category: def.category });
  }

  const playerValues: RadarSeries["values"] = {};
  for (const s of stats) {
    const v = player.counts[s.id];
    const raw = v?.attempted ?? 0;
    playerValues[s.id] = { raw, per: per90(raw, player.minutes) };
  }

  const others = squad.filter((p) => p.playerId !== player.playerId);
  const squadValues: RadarSeries["values"] = {};
  for (const s of stats) {
    if (others.length === 0) {
      squadValues[s.id] = { raw: null, per: null };
      continue;
    }
    // Aggregate first, then divide: the squad rate is total actions over total
    // minutes played. Averaging each player's own ratio would let a 5-minute
    // cameo weigh as much as a full match.
    let rawSum = 0;
    let actionSum = 0;
    let minuteSum = 0;
    for (const p of others) {
      const n = p.counts[s.id]?.attempted ?? 0;
      rawSum += n;
      if (p.minutes && p.minutes > 0) {
        actionSum += n;
        minuteSum += p.minutes;
      }
    }
    squadValues[s.id] = {
      raw: round1(rawSum / others.length),
      per: minuteSum > 0 ? round1((actionSum / minuteSum) * 90) : null,
    };
  }

  const series: RadarSeries[] = [
    { id: player.playerId, label: player.name, values: playerValues },
    { id: "__squad_avg", label: "Squad average", values: squadValues },
  ];

  return { stats, series, perLabel: "Per 90" };
}
