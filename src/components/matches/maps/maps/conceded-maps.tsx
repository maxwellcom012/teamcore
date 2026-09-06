// Conceded goal maps — still own-team-only analysis. A conceded goal is a
// situation against us: the arrow runs from where the danger started to where
// the finish came from, and the breakdown reads our failure modes, not the
// opponent's qualities.
//
// Causes are only ever read from what was actually tagged: a goal without a
// tagged cause is shown as "Not tagged", never inferred.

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
  readConcededScorer,
  readTaggedCause,
} from "@/lib/matches/conceded-goal";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const TYPES = [CONCEDED_GOAL_TYPE] as const;

const UNTAGGED_COLOR = "#94a3b8";

const causeOf = (e: OverlayEvent) => readTaggedCause(e.metadata);

/** Lane the danger came through: the tagged lane, else derived from the origin. */
const laneOf = (e: OverlayEvent): string | null => {
  const tagged = readConcededMeta(e.metadata).channel;
  if (tagged) return tagged;
  return e.y_start != null ? channelOfY(e.y_start).key : null;
};

const laneLabel = (key: string | null): string =>
  CHANNELS.find((c) => c.key === key)?.label ?? "Unknown lane";

// Interactive legend: one chip per tagged cause plus an explicit untagged chip.
const causeLegend = [
  ...CONCESSION_CAUSES.map((c) => ({
    label: c.label,
    color: c.color,
    shape: "dot" as const,
    match: (e: OverlayEvent) => causeOf(e) === c.key,
  })),
  {
    label: "Not tagged",
    color: UNTAGGED_COLOR,
    shape: "dot" as const,
    match: (e: OverlayEvent) => causeOf(e) === null,
  },
];

/**
 * Per-goal context drawn beside the finish point: minute, lane, tagged cause
 * and — only when it was tagged — the scorer. Nothing here is inferred.
 */
function ConcededDetailLayer() {
  const { events, hoveredId, selectedIds } = useLayerContext();
  return (
    <g pointerEvents="none">
      {events.map((e) => {
        const x = e.x_end ?? e.x_start;
        const y = e.y_end ?? e.y_start;
        if (x == null || y == null) return null;
        const active = hoveredId === e.id || selectedIds.has(e.id);
        const cause = causeOf(e);
        const def = cause ? CONCESSION_CAUSES.find((c) => c.key === cause) : null;
        const scorer = readConcededScorer(e.metadata);
        const lines = [
          `${e.minute}'${scorer ? ` — ${scorer}` : ""}`,
          `${laneLabel(laneOf(e))} · ${def?.short ?? "Not tagged"}`,
        ];
        const px = Math.min(x * 1.5, 138);
        return (
          <g key={e.id} opacity={active ? 1 : 0.85}>
            {lines.map((line, i) => (
              <text
                key={i}
                x={px}
                y={y - 3.4 + i * 3.2}
                textAnchor="middle"
                fontSize={i === 0 ? 3.1 : 2.5}
                fontWeight={i === 0 ? 800 : 600}
                fill={i === 0 ? (def?.color ?? UNTAGGED_COLOR) : "currentColor"}
                className={i === 0 ? undefined : "fill-foreground"}
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.85}
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

registerMap({
  id: "conceded-goals-map",
  title: "Conceded Goals",
  description:
    "Every goal against us: where the danger started, where the finish came from, the minute and the lane. Click a goal to open its video moment.",
  category: "defensive",
  frame: "full",
  eventTypes: TYPES,
  filter: (e) => e.event_type === CONCEDED_GOAL_TYPE,
  legend: causeLegend,
  render: () => (
    <>
      <DirectionLayer />
      <ArrowsLayer />
      <ConcededDetailLayer />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});

registerMap({
  id: "conceded-channels-map",
  title: "Defensive Channel of Concession",
  description: "Which lane the attacks that scored against us originated in.",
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
  const rows = [
    ...CONCESSION_CAUSES.map((c) => ({
      key: c.key,
      short: c.short,
      color: c.color,
      n: events.filter((e) => causeOf(e) === c.key).length,
    })),
    {
      key: "untagged",
      short: "Not tagged",
      color: UNTAGGED_COLOR,
      n: events.filter((e) => causeOf(e) === null).length,
    },
    // Every tagged cause stays visible (a zero row is information too); the
    // untagged row only appears when untagged goals actually exist.
  ].filter((r) => r.key !== "untagged" || r.n > 0);
  const max = Math.max(1, ...rows.map((r) => r.n));

  const x0 = 34;
  const barW = 82;
  const top = 16;
  const gap = 100 - top - 8 > rows.length * 12 ? 12 : (100 - top - 8) / Math.max(1, rows.length);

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
          <g key={r.key}>
            <text
              x={x0 - 2}
              y={y + 4.6}
              textAnchor="end"
              fontSize={3.4}
              fontWeight={600}
              className="fill-foreground"
              opacity={0.9}
            >
              {r.short}
            </text>
            <rect x={x0} y={y} width={barW} height={6.4} rx={1} fill={r.color} opacity={0.12} />
            <rect
              x={x0}
              y={y}
              width={Math.max(r.n ? 1.2 : 0, w)}
              height={6.4}
              rx={1}
              fill={r.color}
              opacity={0.75}
            />
            <text x={x0 + barW + 2} y={y + 4.6} fontSize={3.4} fontWeight={800} fill={r.color}>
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
  description: "Our tagged failure modes behind the goals against us — untagged goals stay separate.",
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
