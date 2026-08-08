// Conceded goal maps — still own-team-only analysis. A conceded goal is a
// situation against us: the arrow runs from where the danger started to where
// the finish came from, and the breakdown reads our failure modes, not the
// opponent's qualities.

import { registerMap } from "../map-engine/map-registry";
import {
  ArrowsLayer,
  BookmarksLayer,
  ChannelsLayer,
  DirectionLayer,
  SelectionLayer,
} from "../map-engine/layers";
import { useLayerContext } from "../map-engine/layers/layer-context";
import { CHANNELS, channelOfY } from "../map-engine/channels";
import {
  CONCEDED_GOAL_TYPE,
  CONCESSION_CAUSES,
  readConcededMeta,
} from "@/lib/matches/conceded-goal";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const TYPES = [CONCEDED_GOAL_TYPE] as const;

const causeOf = (e: OverlayEvent) => readConcededMeta(e.metadata).cause;

/** Lane the danger came through: the tagged lane, else derived from the origin. */
const laneOf = (e: OverlayEvent): string | null => {
  const tagged = readConcededMeta(e.metadata).channel;
  if (tagged) return tagged;
  return e.y_start != null ? channelOfY(e.y_start).key : null;
};

// Interactive legend: one chip per cause — clicking hides exactly those goals.
const causeLegend = CONCESSION_CAUSES.map((c) => ({
  label: c.label,
  color: c.color,
  shape: "dot" as const,
  match: (e: OverlayEvent) => causeOf(e) === c.key,
}));

registerMap({
  id: "conceded-goals-map",
  title: "Conceded Goals",
  description: "Every goal against us: where the danger started and where the finish came from.",
  category: "defensive",
  frame: "full",
  eventTypes: TYPES,
  filter: (e) => e.event_type === CONCEDED_GOAL_TYPE,
  legend: causeLegend,
  render: () => (
    <>
      <DirectionLayer />
      <ArrowsLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "conceded-channels-map",
  title: "Defensive Channel of Concession",
  description: "Which lane the goals against us arrived through.",
  category: "defensive",
  frame: "full",
  eventTypes: TYPES,
  filter: (e) => e.event_type === CONCEDED_GOAL_TYPE,
  legend: CHANNELS.map((c) => ({
    label: c.label,
    color: c.color,
    shape: "dot" as const,
    match: (e: OverlayEvent) => laneOf(e) === c.key,
  })),
  render: () => (
    <>
      <ChannelsLayer toward="defend" noun="goals against" />
      <DirectionLayer />
      <ArrowsLayer showEndRing={false} />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

/** Horizontal bar breakdown, drawn in the shared 150x100 pitch space. */
function CausesBreakdownLayer() {
  const { events } = useLayerContext();
  const total = events.length;
  const rows = CONCESSION_CAUSES.map((c) => ({
    def: c,
    n: events.filter((e) => causeOf(e) === c.key).length,
  }));
  const max = Math.max(1, ...rows.map((r) => r.n));

  const x0 = 34;
  const barW = 82;
  const top = 16;
  const gap = 12;

  return (
    <g pointerEvents="none">
      <rect x={6} y={5} width={138} height={90} rx={2} fill="var(--pitch-surface)" opacity={0.72} />
      <text
        x={75}
        y={11}
        textAnchor="middle"
        fontSize={4.4}
        fontWeight={800}
        className="fill-foreground"
      >
        How we conceded — {total} goal{total === 1 ? "" : "s"}
      </text>

      {rows.map((r, i) => {
        const y = top + i * gap;
        const w = (r.n / max) * barW;
        const share = total ? Math.round((r.n / total) * 100) : 0;
        return (
          <g key={r.def.key}>
            <text
              x={x0 - 2}
              y={y + 4.6}
              textAnchor="end"
              fontSize={3.4}
              fontWeight={600}
              className="fill-foreground"
              opacity={0.9}
            >
              {r.def.short}
            </text>
            <rect x={x0} y={y} width={barW} height={6.4} rx={1} fill={r.def.color} opacity={0.12} />
            <rect
              x={x0}
              y={y}
              width={Math.max(r.n ? 1.2 : 0, w)}
              height={6.4}
              rx={1}
              fill={r.def.color}
              opacity={0.75}
            />
            <text
              x={x0 + barW + 2}
              y={y + 4.6}
              fontSize={3.4}
              fontWeight={800}
              fill={r.def.color}
            >
              {r.n} · {share}%
            </text>
          </g>
        );
      })}
    </g>
  );
}

registerMap({
  id: "conceded-causes-map",
  title: "Concession Causes",
  description: "Our failure modes behind the goals against us.",
  category: "defensive",
  frame: "full",
  eventTypes: TYPES,
  filter: (e) => e.event_type === CONCEDED_GOAL_TYPE,
  legend: causeLegend,
  render: () => (
    <>
      <CausesBreakdownLayer />
      <SelectionLayer />
    </>
  ),
});
