// Presentation summaries for the Analysis Panel. These are simple counts of
// the events the pitch is already showing — the same array, described in
// words. No analytics engine, no persistence, no derived football metrics
// beyond the geometry helpers the maps themselves use.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import {
  isFailureOutcome,
  isSuccessOutcome,
  shotTotals,
} from "@/lib/matches/outcome-classification";

import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { shotsWithXG } from "@/lib/analytics/xg";
import type { MapCategory } from "../map-engine/map-types";
import { CHANNELS, channelOfY } from "../map-engine/channels";
import {
  eventLength,
  inBoxForSide,
  inFinalThird,
  isProgressive,
  passDirection,
  touchInBox,
  touchPoint,
  isLongPass,
} from "../map-engine/pitch-geometry";

export interface StatRow {
  label: string;
  value: string;
  emphasis?: boolean;
}

export interface StatBlock {
  title: string;
  rows: StatRow[];
}

const pct = (n: number, d: number) => (d === 0 ? "—" : `${Math.round((n / d) * 100)}%`);
const one = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : "—");

/** Zone breakdown. `xOf` decides which point is measured so a panel never
 *  mixes start-point and end-point definitions in one list of blocks. */
function thirds(
  events: OverlayEvent[],
  xOf: (e: OverlayEvent) => number | null = (e) => e.x_start ?? null,
): StatBlock {
  let total = 0;
  let def = 0;
  let mid = 0;
  let fin = 0;
  for (const e of events) {
    const x = xOf(e);
    if (x == null) continue;
    total++;
    if (x < 100 / 3) def++;
    else if (x < 200 / 3) mid++;
    else fin++;
  }
  return {
    title: "Pitch Zones",
    rows: [
      { label: "Defensive third", value: `${def} · ${pct(def, total)}` },
      { label: "Middle third", value: `${mid} · ${pct(mid, total)}` },
      { label: "Final third", value: `${fin} · ${pct(fin, total)}` },
    ],
  };
}

/** X of the point the map actually draws (end point when the event has one). */
const drawnX = (e: OverlayEvent) => touchPoint(e)?.x ?? null;


function passingBlocks(events: OverlayEvent[]): StatBlock[] {
  const completed = events.filter((e) => isSuccessOutcome(e)).length;
  const rated = events.filter((e) => isSuccessOutcome(e) || isFailureOutcome(e)).length;
  const unplotted = events.filter((e) => e.x_start == null || e.y_start == null).length;
  let fwd = 0;
  let back = 0;
  let lat = 0;
  let lenSum = 0;
  let lenN = 0;
  for (const e of events) {
    const d = passDirection(e);
    if (d === "forward") fwd++;
    else if (d === "backward") back++;
    else if (d === "lateral") lat++;
    const l =
      eventLength(e) == null
        ? null
        : Math.hypot(((e.x_end ?? 0) - (e.x_start ?? 0)) * 1.05, ((e.y_end ?? 0) - (e.y_start ?? 0)) * 0.68);
    if (l != null) {
      lenSum += l;
      lenN++;
    }
  }
  const key = events.filter((e) =>
    ["pass_key", "chance_created", "assist"].includes(e.event_type),
  ).length;
  const long = events.filter(isLongPass).length;
  const prog = events.filter(isProgressive).length;
  const crosses = events.filter((e) => e.event_type === "cross").length;

  return [
    {
      title: "Passing",
      rows: [
        { label: "Total passes", value: String(events.length), emphasis: true },
        ...(unplotted
          ? [{ label: "Not on map (no location tagged)", value: String(unplotted) }]
          : []),
        {
          label: "Completed",
          value: rated ? String(completed) : "Not recorded",
        },
        {
          label: "Completion",
          value: rated ? pct(completed, rated) : "Not recorded",
          emphasis: true,
        },
        { label: "Average length", value: lenN ? `${one(lenSum / lenN)} m` : "—" },
      ],
    },
    {
      title: "Direction",
      rows: [
        { label: "Forward", value: `${fwd} · ${pct(fwd, events.length)}` },
        { label: "Backward", value: `${back} · ${pct(back, events.length)}` },
        { label: "Lateral", value: `${lat} · ${pct(lat, events.length)}` },
      ],
    },
    {
      title: "Quality",
      rows: [
        { label: "Progressive", value: String(prog) },
        { label: "Key passes", value: String(key) },
        { label: "Long passes", value: String(long) },
        { label: "Crosses", value: String(crosses) },
      ],
    },
    thirds(events),
  ];
}

const SHOT_EVENTS = ["shot", "goal", "penalty", "own_goal"];
/** Maps whose subject is the shot itself — no touch-volume rows there. */
const SHOT_MAP_IDS = new Set(["shot-map"]);
/** Maps whose subject is touch volume — no shooting rows there. */
const TOUCH_MAP_IDS = new Set(["touches-in-box-map", "attacking-heat-map", "dribbles-map"]);

/** Shooting is always measured from where the shot was taken (the origin),
 *  never from the ball's end point, which sits in the goal mouth. */
function shootingBlock(shots: OverlayEvent[]): StatBlock {
  // Shot semantics come from the configured taxonomy (Goal / On Target /
  // Off Target / Blocked, plus verified legacy values).
  // One row per attempt: a goal tagged alongside its shot is one shot.
  const attempts = resolveShotAttempts(shots);
  const totals = shotTotals(attempts);
  const insideBox = attempts.filter((e) => inBoxForSide(e, e.x_start, e.y_start)).length;

  let distSum = 0;
  let distN = 0;
  for (const e of attempts) {
    if (e.x_start == null || e.y_start == null) continue;
    const dx = 100 - e.x_start;
    const dy = 50 - e.y_start;
    distSum += Math.sqrt(dx * dx + dy * dy);
    distN++;
  }

  // Baseline location-based xG for the same shots (one value per shot).
  const withXg = shotsWithXG(
    shots.map((e) => ({ ...e, match_id: "", x_start: e.x_start ?? null, y_start: e.y_start ?? null })),
  );
  const valued = withXg.filter((s) => s.xg.xg != null);
  const totalXg = valued.reduce((sum, s) => sum + (s.xg.xg ?? 0), 0);

  return {
    title: "Shooting",
    rows: [
      { label: "Shots", value: String(totals.attempts), emphasis: true },
      { label: "Goals", value: String(totals.goals), emphasis: true },
      { label: "On target", value: String(totals.onTarget) },
      { label: "Off target", value: String(totals.offTarget) },
      ...(totals.blocked ? [{ label: "Blocked", value: String(totals.blocked) }] : []),
      {
        label: "Shot accuracy",
        value: totals.accuracy == null ? "—" : `${one(totals.accuracy)}%`,
      },
      ...(totals.unknown
        ? [{ label: "Unclassified results", value: String(totals.unknown) }]
        : []),
      {
        label: "xG",
        value: valued.length ? totalXg.toFixed(2) : "—",
        emphasis: true,
      },
      {
        label: "xG per shot",
        value: valued.length ? (totalXg / valued.length).toFixed(2) : "—",
      },
      { label: "Shots inside box", value: String(insideBox) },
      { label: "Shots outside box", value: String(attempts.length - insideBox) },
      { label: "Avg. distance", value: distN ? `${one(distSum / distN)} u` : "—" },
    ],
  };
}

/** Volume rows use the exact point the pitch draws, so they can never
 *  disagree with the Pitch Zones block below them. */
function volumeBlock(events: OverlayEvent[]): StatBlock {
  const dribbles = events.filter((e) => e.event_type === "dribble");
  const dribbleWon = dribbles.filter((e) => isSuccessOutcome(e)).length;
  const boxTouches = events.filter(touchInBox).length;
  const finalThird = events.filter((e) => inFinalThird(drawnX(e))).length;
  return {
    title: "Attacking Volume",
    rows: [
      { label: "Actions shown", value: String(events.length), emphasis: true },
      { label: "Touches in box", value: String(boxTouches) },
      { label: "Final third actions", value: String(finalThird) },
      ...(dribbles.length
        ? [
            { label: "Dribbles", value: String(dribbles.length) },
            { label: "Dribble success", value: pct(dribbleWon, dribbles.length) },
          ]
        : []),
    ],
  };
}

function shootersBlock(
  shots: OverlayEvent[],
  nameOf?: (id: string) => string | undefined,
): StatBlock | null {
  if (!nameOf) return null;
  const attempts = resolveShotAttempts(shots);
  const withXg = shotsWithXG(
    attempts.map((e) => ({ ...e, match_id: "", x_start: e.x_start ?? null, y_start: e.y_start ?? null })),
  );
  const acc = new Map<string, { name: string; n: number; xgs: number[] }>();
  for (const s of withXg) {
    const id = (s.event as unknown as OverlayEvent).player_id;
    if (!id) continue;
    const name = nameOf(id);
    if (!name) continue;
    const cur = acc.get(id) ?? { name, n: 0, xgs: [] };
    cur.n++;
    if (s.xg.xg != null) cur.xgs.push(s.xg.xg);
    acc.set(id, cur);
  }
  if (!acc.size) return null;
  return {
    title: "Shots by Player",
    rows: [...acc.values()]
      .sort((a, b) => b.n - a.n)
      .map((p) => {
        const total = p.xgs.reduce((a, b) => a + b, 0);
        const each = p.xgs.map((x) => x.toFixed(2)).join(", ");
        return {
          label: `${p.name} (${each || "no xG"})`,
          value: `${p.n} · ${p.xgs.length ? total.toFixed(2) : "—"} xG`,
        };
      }),
  };
}

function attackingBlocks(
  events: OverlayEvent[],
  mapId?: string,
  nameOf?: (id: string) => string | undefined,
): StatBlock[] {
  const shots = events.filter((e) => SHOT_EVENTS.includes(e.event_type));

  if (mapId && SHOT_MAP_IDS.has(mapId)) {
    const by = shootersBlock(shots, nameOf);
    return [shootingBlock(shots), ...(by ? [by] : []), thirds(resolveShotAttempts(shots))];
  }

  // Touch-volume view: the drawn points are touches, not shots.
  if (mapId && TOUCH_MAP_IDS.has(mapId)) {
    return [volumeBlock(events), thirds(events, drawnX)];
  }

  const blocks: StatBlock[] = [];
  if (shots.length) blocks.push(shootingBlock(shots));
  blocks.push(volumeBlock(events));
  blocks.push(thirds(events, drawnX));
  return blocks;
}


function defensiveBlocks(events: OverlayEvent[]): StatBlock[] {
  const count = (t: string) => events.filter((e) => e.event_type === t).length;
  // Interceptions, clearances, blocks and recoveries carry no won/lost result,
  // so the success rate is measured only over contested actions.
  const contested = events.filter((e) => isSuccessOutcome(e) || isFailureOutcome(e));
  const won = contested.filter((e) => isSuccessOutcome(e)).length;
  // Only the action types this map actually shows — a map never lists
  // families it does not draw (those belong to the other defensive maps).
  const typeRows = [
    { label: "Recoveries", n: count("turnover_won") },
    { label: "Interceptions", n: count("interception") },
    { label: "Tackles", n: count("tackle") },
    { label: "Blocks", n: count("block") },
    { label: "Clearances", n: count("clearance") },
    { label: "Duels", n: count("duel") + count("aerial_duel") },
    { label: "Second balls", n: count("second_ball") },
    { label: "Errors leading to shot", n: count("error_leading_to_shot") },
  ]
    .filter((r) => r.n > 0)
    .map((r) => ({ label: r.label, value: String(r.n) }));
  return [
    {
      title: "Defensive Actions",
      rows: [
        { label: "Total actions", value: String(events.length), emphasis: true },
        ...typeRows,
        ...(contested.length
          ? [
              { label: "Contested actions", value: String(contested.length) },
              {
                label: "Success rate (contested)",
                value: pct(won, contested.length),
                emphasis: true,
              },
            ]
          : []),
      ],
    },
    thirds(events),
  ];
}

function goalkeepingBlocks(events: OverlayEvent[]): StatBlock[] {
  const count = (t: string) => events.filter((e) => e.event_type === t).length;
  const distribution = events.filter((e) => e.event_type === "goal_kick");
  // Goal kicks are frequently tagged without a result. Only the ones that
  // carry a recorded result form the completion denominator; with none, the
  // row reports that instead of showing a false 0%.
  const rated = distribution.filter((e) => isSuccessOutcome(e) || isFailureOutcome(e));
  const completed = rated.filter((e) => isSuccessOutcome(e)).length;
  // Average distribution length spans every distributing action that carries
  // both a start and an end point (goal kicks and clearances).
  let lenSum = 0;
  let lenN = 0;
  for (const e of events) {
    if (e.event_type !== "goal_kick" && e.event_type !== "clearance") continue;
    const l = eventLength(e);
    if (l != null) {
      lenSum += l;
      lenN++;
    }
  }
  return [
    {
      title: "Goalkeeper",
      rows: [
        { label: "Total actions", value: String(events.length), emphasis: true },
        { label: "Saves", value: String(count("save")) },
        ...(["penalty_save", "claim", "punch", "sweeper_keeper"] as const)
          .filter((t) => count(t) > 0)
          .map((t) => ({
            label: { penalty_save: "Penalty saves", claim: "Claims", punch: "Punches", sweeper_keeper: "Sweeper actions" }[t],
            value: String(count(t)),
          })),
        { label: "Goal kicks", value: String(distribution.length) },
        {
          label: "Distribution completed",
          value: rated.length ? `${completed} · ${pct(completed, rated.length)}` : "Not recorded",
        },
        { label: "Clearances", value: String(count("clearance")) },
        { label: "Avg. distribution", value: lenN ? `${one(lenSum / lenN)} u` : "—" },

      ],
    },
    thirds(events),
  ];
}


function setPieceBlocks(events: OverlayEvent[]): StatBlock[] {
  const count = (t: string) => events.filter((e) => e.event_type === t).length;
  return [
    {
      title: "Set Pieces",
      rows: [
        { label: "Total restarts", value: String(events.length), emphasis: true },
        { label: "Corners won", value: String(count("corner_won")) },
        { label: "Corners conceded", value: String(count("corner_conceded")) },
        { label: "Throw-ins", value: String(count("throw_in")) },
        { label: "Goal kicks", value: String(count("goal_kick")) },
        { label: "Free kicks played", value: String(count("free_kick")) },
        { label: "Free kicks won", value: String(count("foul_won")) },

        { label: "Penalties", value: String(count("penalty")) },
      ],
    },
    thirds(events),
  ];
}

function overviewBlocks(events: OverlayEvent[]): StatBlock[] {
  const byType = new Map<string, number>();
  for (const e of events) byType.set(e.event_type, (byType.get(e.event_type) ?? 0) + 1);
  const top = [...byType.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return [
    {
      title: "Density",
      rows: [{ label: "Actions shown", value: String(events.length), emphasis: true }],
    },
    {
      title: "Most Frequent Actions",
      rows: top.map(([t, n]) => ({ label: t.replace(/_/g, " "), value: String(n) })),
    },
    thirds(events),
  ];
}

/** Channel maps show the five-lane breakdown — the same bucketing the
 *  ChannelsLayer draws (action origin), so panel and pitch always agree. */
const CHANNEL_MAP_TITLES: Record<string, string> = {
  "attacking-channels-map": "Attacks by Channel",
  "defensive-channels-map": "Attacks Against by Channel",
  "box-entry-channels-map": "Box Entries by Channel",
};

function channelBlock(events: OverlayEvent[], title: string): StatBlock {
  const counts = new Map<string, number>();
  let total = 0;
  for (const e of events) {
    if (e.y_start == null) continue;
    const key = channelOfY(e.y_start).key;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total++;
  }
  return {
    title,
    rows: [
      ...CHANNELS.map((c) => {
        const n = counts.get(c.key) ?? 0;
        return { label: c.label, value: `${n} · ${pct(n, total)}` };
      }),
      { label: "Total", value: String(total), emphasis: true },
    ],
  };
}

/** Builds the Analysis Panel content for the active visualization. */
export function buildStatBlocks(
  category: MapCategory,
  events: OverlayEvent[],
  mapId?: string,
  nameOf?: (id: string) => string | undefined,
): StatBlock[] {
  if (!events.length) return [];
  const channelTitle = mapId ? CHANNEL_MAP_TITLES[mapId] : undefined;
  if (channelTitle) return [channelBlock(events, channelTitle), thirds(events)];
  switch (category) {
    case "passing":
      return passingBlocks(events);
    case "attacking":
      return attackingBlocks(events, mapId, nameOf);
    case "defensive":
      return defensiveBlocks(events);
    case "goalkeeping":
      return goalkeepingBlocks(events);
    case "set_pieces":
      return setPieceBlocks(events);
    default:
      return overviewBlocks(events);
  }
}

/** Top contributors for the current view — presentation ranking only. */
export function topContributors(
  events: OverlayEvent[],
  nameOf: (id: string) => string | undefined,
  limit = 6,
): Array<{ id: string; name: string; count: number; success: number }> {
  const acc = new Map<string, { count: number; success: number }>();
  for (const e of events) {
    if (!e.player_id) continue;
    const cur = acc.get(e.player_id) ?? { count: 0, success: 0 };
    cur.count++;
    if (isSuccessOutcome(e)) cur.success++;
    acc.set(e.player_id, cur);
  }
  return [...acc.entries()]
    .map(([id, v]) => ({ id, name: nameOf(id) ?? "Unknown", ...v }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
