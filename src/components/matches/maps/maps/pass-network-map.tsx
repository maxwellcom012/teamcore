// Pass Network — our own team only. Nodes are each player's average pass
// origin, edges are completed passes between two of our players (using the
// already tagged passer / receiver pair). Presentation only: it aggregates
// the events the engine already handed down, no new metrics are stored.

import { registerMap } from "../map-engine/map-registry";
import { BookmarksLayer, SelectionLayer, useLayerContext } from "../map-engine/layers";
import { CATEGORY_COLOR, OUTCOME_COLOR } from "@/components/matches/tagging/event-colors";

const PASS_TYPES = ["pass", "pass_key", "cross", "through_ball", "long_ball"] as const;

function PassNetwork() {
  const { events, roster } = useLayerContext();

  const own = events.filter((e) => e.side !== "opponent");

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

  // Edges: completed passes between two known players (undirected pairs).
  const edges = new Map<string, { a: string; b: string; n: number }>();
  for (const e of own) {
    if (e.outcome !== "successful") continue;
    const a = e.player_id;
    const b = e.related_player_id;
    if (!a || !b || a === b || !pos.has(a) || !pos.has(b)) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const cur = edges.get(key) ?? { a, b, n: 0 };
    cur.n += 1;
    edges.set(key, cur);
  }

  const maxEdge = Math.max(1, ...[...edges.values()].map((e) => e.n));
  const maxNode = Math.max(1, ...[...pos.values()].map((p) => p.n));

  return (
    <g pointerEvents="none">
      <g>
        {[...edges.entries()].map(([key, e]) => {
          const a = pos.get(e.a)!;
          const b = pos.get(e.b)!;
          const t = e.n / maxEdge;
          return (
            <line
              key={key}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={CATEGORY_COLOR.passing}
              strokeWidth={0.18 + t * 0.85}
              strokeLinecap="round"
              opacity={0.25 + t * 0.5}
            />
          );
        })}
      </g>
      <g>
        {[...pos.entries()].map(([id, p]) => {
          const r = 1.4 + (p.n / maxNode) * 1.6;
          const label = roster.get(id)?.jersey_number;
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
  description: "Average positions and passing links between our players.",
  category: "passing",
  eventTypes: PASS_TYPES,
  legend: [
    { label: "Player (pass volume)", color: OUTCOME_COLOR.successful, shape: "dot" },
    { label: "Passing link (frequency)", color: CATEGORY_COLOR.passing, shape: "line" },
  ],
  render: () => (
    <>
      <PassNetwork />
      <BookmarksLayer />
      <SelectionLayer />
    </>
  ),
});
