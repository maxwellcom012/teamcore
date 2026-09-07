// Pass Matrix — zone-to-zone passing volume for our own team.
//
// The pitch is split into the canonical 5 tactical lanes (see channels.ts) and
// 3 thirds (see pitch-geometry.ts FINAL_THIRD_X), giving the 15-zone matrix
// analysts use to read where the ball is circulated and where it is delivered.
//
// Definitions are NOT redeclared here:
//   * what counts as a pass  -> PASS_EVENT_TYPES / isPassEvent (action-taxonomy)
//   * what counts as complete -> isSuccessOutcome (outcome-classification)
//   * accuracy denominators   -> ratioTotals (action-taxonomy), so undecided
//     passes are reported, never guessed.
// Presentation only: it aggregates the events the engine already filtered and
// stores nothing.

import { registerMap } from "../map-engine/map-registry";
import { BookmarksLayer, SelectionLayer, useLayerContext } from "../map-engine/layers";
import { useMapOption } from "../map-engine/map-options";
import { CHANNELS, channelOfY } from "../map-engine/channels";
import { FINAL_THIRD_X } from "../map-engine/pitch-geometry";
import { CATEGORY_COLOR } from "@/components/matches/tagging/event-colors";
import {
  PASS_EVENT_TYPES,
  isPassEvent,
  ratioTotals,
} from "@/lib/matches/action-taxonomy";
import { isSuccessOutcome } from "@/lib/matches/outcome-classification";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const THIRDS = [
  { key: "def", label: "Defensive third", xMin: 0, xMax: 100 / 3 },
  { key: "mid", label: "Middle third", xMin: 100 / 3, xMax: FINAL_THIRD_X },
  { key: "att", label: "Final third", xMin: FINAL_THIRD_X, xMax: 100 },
] as const;

function thirdIndexOfX(x: number): number {
  if (x < THIRDS[1].xMin) return 0;
  if (x < THIRDS[2].xMin) return 1;
  return 2;
}

interface Zone {
  ti: number;
  ci: number;
}

function zoneOf(x: number | null | undefined, y: number | null | undefined): Zone | null {
  if (x == null || y == null) return null;
  const ci = CHANNELS.indexOf(channelOfY(y));
  if (ci < 0) return null;
  return { ti: thirdIndexOfX(x), ci };
}

const zoneKey = (z: Zone) => `${z.ti}:${z.ci}`;

/** Cell centre in stage units (pitch is 150 × 100). */
function centreOf(z: Zone): { x: number; y: number } {
  const t = THIRDS[z.ti];
  const c = CHANNELS[z.ci];
  return { x: ((t.xMin + t.xMax) / 2) * 1.5, y: (c.yMin + c.yMax) / 2 };
}

function PassMatrix() {
  const { events } = useLayerContext();
  const minPasses = useMapOption("minPasses", 2);

  const passes = events.filter((e) => e.side !== "opponent" && isPassEvent(e));

  // Per-zone volume from the pass ORIGIN, with shared accuracy accounting.
  const cells = new Map<string, { zone: Zone; events: OverlayEvent[] }>();
  for (const e of passes) {
    const z = zoneOf(e.x_start, e.y_start);
    if (!z) continue;
    const key = zoneKey(z);
    const cur = cells.get(key) ?? { zone: z, events: [] };
    cur.events.push(e);
    cells.set(key, cur);
  }

  // Zone-to-zone flows: completed passes only, so an arrow always means the
  // ball actually arrived in that zone.
  const flows = new Map<string, { from: Zone; to: Zone; n: number }>();
  for (const e of passes) {
    if (!isSuccessOutcome(e)) continue;
    const a = zoneOf(e.x_start, e.y_start);
    const b = zoneOf(e.x_end, e.y_end);
    if (!a || !b) continue;
    if (a.ti === b.ti && a.ci === b.ci) continue;
    const key = `${zoneKey(a)}>${zoneKey(b)}`;
    const cur = flows.get(key) ?? { from: a, to: b, n: 0 };
    cur.n += 1;
    flows.set(key, cur);
  }
  for (const [key, f] of [...flows]) if (f.n < minPasses) flows.delete(key);

  const maxCell = Math.max(1, ...[...cells.values()].map((c) => c.events.length));
  const maxFlow = Math.max(1, ...[...flows.values()].map((f) => f.n));

  return (
    <g pointerEvents="none">
      <g>
        {[...cells.values()].map(({ zone, events: zoneEvents }) => {
          const t = THIRDS[zone.ti];
          const c = CHANNELS[zone.ci];
          const totals = ratioTotals(zoneEvents);
          const share = zoneEvents.length / maxCell;
          const centre = centreOf(zone);
          return (
            <g key={zoneKey(zone)}>
              <rect
                x={t.xMin * 1.5}
                y={c.yMin}
                width={(t.xMax - t.xMin) * 1.5}
                height={c.yMax - c.yMin}
                fill={CATEGORY_COLOR.passing}
                opacity={0.06 + share * 0.42}
              />
              <text
                x={centre.x}
                y={centre.y - 1.4}
                fontSize={4.4}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-foreground"
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.9}
              >
                {zoneEvents.length}
              </text>
              <text
                x={centre.x}
                y={centre.y + 3.4}
                fontSize={2.6}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-muted-foreground"
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.8}
              >
                {totals.accuracy == null ? "no result tagged" : `${Math.round(totals.accuracy)}%`}
              </text>
            </g>
          );
        })}
      </g>

      <g>
        {[...flows.entries()].map(([key, f]) => {
          const a = centreOf(f.from);
          const b = centreOf(f.to);
          const w = f.n / maxFlow;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const sx = a.x + ux * 4;
          const sy = a.y + uy * 4;
          const ex = b.x - ux * 4;
          const ey = b.y - uy * 4;
          const px = -uy;
          const py = ux;
          const hs = 0.9 + w * 0.9;
          const bx = ex - ux * hs * 2;
          const by = ey - uy * hs * 2;
          return (
            <g key={key} opacity={0.35 + w * 0.55}>
              <line
                x1={sx}
                y1={sy}
                x2={bx}
                y2={by}
                stroke={CATEGORY_COLOR.passing}
                strokeWidth={0.3 + w * 1.1}
                strokeLinecap="round"
              />
              <path
                d={`M ${ex} ${ey} L ${bx + px * hs} ${by + py * hs} L ${bx - px * hs} ${by - py * hs} Z`}
                fill={CATEGORY_COLOR.passing}
              />
            </g>
          );
        })}
      </g>
    </g>
  );
}

registerMap({
  id: "pass-matrix-map",
  title: "Pass Matrix",
  description:
    "Zone-to-zone passing: pass volume and accuracy per lane × third, with completed-pass flows between zones.",
  category: "passing",
  frame: "full",
  eventTypes: PASS_EVENT_TYPES,
  filter: (e: OverlayEvent) => e.side !== "opponent",
  options: [{ key: "minPasses", label: "Min passes per flow", min: 1, max: 15, default: 2 }],
  legend: [
    { label: "Zone pass volume (shade)", color: CATEGORY_COLOR.passing, shape: "dot" },
    { label: "Completed zone-to-zone flow", color: CATEGORY_COLOR.passing, shape: "arrow" },
  ],
  render: () => (
    <>
      <PassMatrix />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
