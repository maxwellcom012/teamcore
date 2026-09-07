// Pass Network — our own team only. Nodes are each player's average pass
// origin labelled with shirt number + name; edges are DIRECTED completed
// passes (from → to) drawn as hairline curved arcs with small heads, so the
// two directions between a pair separate visually and you can read exactly
// who passed to whom. Presentation only: it aggregates the events the
// engine already handed down, no new metrics are stored.

import { registerMap } from "../map-engine/map-registry";
import { BookmarksLayer, SelectionLayer, useLayerContext } from "../map-engine/layers";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";
import { useMapOption } from "../map-engine/map-options";
import { PASS_EVENT_TYPES, isPassEvent } from "@/lib/matches/action-taxonomy";
import { isSuccessOutcome } from "@/lib/matches/outcome-classification";

// Pass family and completion meaning come from the shared taxonomy, so this
// map counts exactly the same passes as every metric and every other map.
const PASS_TYPES = PASS_EVENT_TYPES;

/** Football-style short name: last name, falling back to the full name. */
function shortName(full: string | undefined): string | null {
  if (!full) return null;
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : parts[parts.length - 1];
}

function PassNetwork() {
  const { events, roster } = useLayerContext();
  // Minimum completed passes for a link to be drawn (analyst-controlled).
  const minPasses = useMapOption("minPasses", 1);

  const own = events.filter((e) => e.side !== "opponent" && isPassEvent(e));

  // Node positions: average pass origin per player.
  const nodes = new Map<string, { x: number; y: number; n: number }>();
  for (const e of own) {
    if (!e.player_id || e.x_start == null || e.y_start == null) continue;
    const cur = nodes.get(e.player_id) ?? { x: 0, y: 0, n: 0 };
    cur.x += e.x_start;
    cur.y += e.y_start;
    cur.n += 1;
    nodes.set(e.player_id, cur);
  }

  const pos = new Map<string, { x: number; y: number; n: number }>();
  for (const [id, v] of nodes) {
    if (v.n < 2) continue;
    pos.set(id, { x: (v.x / v.n) * 1.5, y: v.y / v.n, n: v.n });
  }

  const maxNode = Math.max(1, ...[...pos.values()].map((p) => p.n));
  const radii = new Map<string, number>();
  for (const [id, p] of pos) radii.set(id, 1.4 + (p.n / maxNode) * 1.6);

  // Directed edges: completed passes from one known player to another.
  const edges = new Map<string, { from: string; to: string; n: number }>();
  for (const e of own) {
    if (!isSuccessOutcome(e)) continue;
    const a = e.player_id;
    const b = e.related_player_id;
    if (!a || !b || a === b || !pos.has(a) || !pos.has(b)) continue;
    const key = `${a}|${b}`;
    const cur = edges.get(key) ?? { from: a, to: b, n: 0 };
    cur.n += 1;
    edges.set(key, cur);
  }

  for (const [key, e] of [...edges]) if (e.n < minPasses) edges.delete(key);

  const maxEdge = Math.max(1, ...[...edges.values()].map((e) => e.n));

  return (
    <g pointerEvents="none">
      <g>
        {[...edges.entries()].map(([key, e]) => {
          const a = pos.get(e.from)!;
          const b = pos.get(e.to)!;
          const t = e.n / maxEdge;

          // Trim both ends so the shaft runs circle-edge → circle-edge.
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          const sx = a.x + ux * ((radii.get(e.from) ?? 1.4) + 0.5);
          const sy = a.y + uy * ((radii.get(e.from) ?? 1.4) + 0.5);
          const ex = b.x - ux * ((radii.get(e.to) ?? 1.4) + 0.9);
          const ey = b.y - uy * ((radii.get(e.to) ?? 1.4) + 0.9);

          // Curve to the left of travel — a→b and b→a separate visually.
          const nx = -uy;
          const ny = ux;
          const bend = Math.min(4, Math.max(1.4, len * 0.12));
          const cx = (sx + ex) / 2 + nx * bend;
          const cy = (sy + ey) / 2 + ny * bend;

          // Arrowhead sized by link weight, aligned with the end tangent.
          const tx = ex - cx;
          const ty = ey - cy;
          const tl = Math.hypot(tx, ty) || 1;
          const hx = tx / tl;
          const hy = ty / tl;
          const px = -hy;
          const py = hx;
          const hs = 0.55 + t * 0.4;
          const bx = ex - hx * hs * 1.8;
          const by = ey - hy * hs * 1.8;

          return (
            <g key={key}>
              <path
                d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
                fill="none"
                stroke={CATEGORY_COLOR.passing}
                strokeWidth={0.16 + t * 0.6}
                strokeLinecap="round"
                opacity={0.28 + t * 0.5}
              />
              <path
                d={`M ${ex} ${ey} L ${bx + px * hs} ${by + py * hs} L ${bx - px * hs} ${by - py * hs} Z`}
                fill={CATEGORY_COLOR.passing}
                opacity={0.45 + t * 0.5}
              />
            </g>
          );
        })}
      </g>
      <g>
        {[...pos.entries()].map(([id, p]) => {
          const r = radii.get(id) ?? 1.4;
          const player = roster.get(id);
          const label = player?.jersey_number;
          const name = shortName(player?.full_name);
          return (
            <g key={id}>
              <circle
                cx={p.x}
                cy={p.y}
                r={r}
                fill="var(--pitch-surface)"
                stroke={OUTCOME_COLOR.successful}
                strokeWidth={0.32}
              />
              {label != null && (
                <text
                  x={p.x}
                  y={p.y}
                  fill="currentColor"
                  className="fill-foreground"
                  fontSize={r * 0.95}
                  fontWeight={700}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {label}
                </text>
              )}
              {name && (
                <text
                  x={p.x}
                  y={p.y + r + 2.5}
                  fontSize={2.4}
                  fontWeight={600}
                  textAnchor="middle"
                  className="fill-foreground"
                  paintOrder="stroke"
                  stroke="var(--pitch-surface)"
                  strokeWidth={0.7}
                >
                  {name}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </g>
  );
}

registerMap({
  id: "pass-network-map",
  title: "Pass Network",
  description: "Average positions with player names and directed passing links (from → to).",
  category: "passing",
  eventTypes: PASS_TYPES,
  options: [{ key: "minPasses", label: "Min passes per link", min: 1, max: 8, default: 1 }],
  legend: [
    { label: "Player (shirt · name · volume)", color: OUTCOME_COLOR.successful, shape: "dot" },
    { label: "Directed passes (from → to)", color: CATEGORY_COLOR.passing, shape: "arrow" },
  ],
  render: () => (
    <>
      <PassNetwork />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
