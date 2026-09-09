// Passing network. Two clearly separated kinds of information:
//   * the links are TAGGED — passer and receiver as recorded on the event;
//   * the node positions are DERIVED — each player's average pass origin. They
//     are a visual aid for reading the links, not the player's tagged position
//     and not a formation.
// Players who never had a pass origin tagged cannot be placed, so they are
// listed underneath instead of being dropped or guessed onto the pitch.

import type { NetworkNode, PassCombination } from "@/lib/team-passing";
import { PitchFrame, px, Empty } from "./passing-primitives";

export interface NetworkPlayer {
  id: string;
  name: string;
  jersey: number | null;
}

export function PassNetworkMap({
  nodes,
  edges,
  roster,
}: {
  nodes: readonly NetworkNode[];
  edges: readonly PassCombination[];
  roster: Map<string, NetworkPlayer>;
}) {
  if (nodes.length === 0) {
    return <Empty>No pass has a tagged origin yet, so no network can be drawn.</Empty>;
  }
  const byId = new Map(nodes.map((n) => [n.playerId, n]));
  const maxPasses = Math.max(...nodes.map((n) => n.passes), 1);
  const maxEdge = Math.max(...edges.map((e) => e.count), 1);
  const drawable = edges.filter((e) => byId.has(e.from) && byId.has(e.to));

  return (
    <PitchFrame>
      {drawable.map((e) => {
        const a = byId.get(e.from)!;
        const b = byId.get(e.to)!;
        return (
          <line
            key={`${e.from}-${e.to}`}
            x1={px(a.x)}
            y1={a.y}
            x2={px(b.x)}
            y2={b.y}
            stroke="hsl(var(--primary))"
            strokeWidth={0.25 + (e.count / maxEdge) * 1.1}
            strokeLinecap="round"
            opacity={0.25 + (e.count / maxEdge) * 0.5}
          />
        );
      })}
      {nodes.map((n) => {
        const p = roster.get(n.playerId);
        const r = 1.8 + (n.passes / maxPasses) * 2.6;
        return (
          <g key={n.playerId}>
            <circle
              cx={px(n.x)}
              cy={n.y}
              r={r}
              fill="hsl(var(--primary))"
              opacity={0.85}
              stroke="var(--pitch-line)"
              strokeWidth={0.18}
            />
            <text
              x={px(n.x)}
              y={n.y + 0.9}
              textAnchor="middle"
              fontSize={2.4}
              fontWeight={700}
              fill="hsl(var(--primary-foreground))"
            >
              {p?.jersey ?? ""}
            </text>
            <text
              x={px(n.x)}
              y={n.y + r + 3}
              textAnchor="middle"
              fontSize={2.8}
              fill="currentColor"
              opacity={0.8}
            >
              {p?.name ?? "Unknown"}
            </text>
          </g>
        );
      })}
    </PitchFrame>
  );
}
