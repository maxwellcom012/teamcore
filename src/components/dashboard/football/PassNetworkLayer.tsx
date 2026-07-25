// Pass network layer — nodes + edges provided by the caller.
// No clustering, no aggregation, no weight computation.
import { toPitchX, toPitchY } from "./pitch-geometry";

export interface PassNetworkNode {
  id: string;
  x: number; // [0, 1]
  y: number; // [0, 1]
  label?: string;
  size?: number; // radius override
}

export interface PassNetworkEdge {
  id: string;
  fromId: string;
  toId: string;
  weight?: number; // [0, 1]
}

export interface PassNetworkLayerProps {
  nodes: PassNetworkNode[];
  edges: PassNetworkEdge[];
  nodeColor?: string;
  edgeColor?: string;
  nodeRadius?: number;
  edgeMaxWidth?: number;
  labelColor?: string;
}

export function PassNetworkLayer({
  nodes,
  edges,
  nodeColor = "hsl(var(--primary))",
  edgeColor = "hsl(var(--primary))",
  nodeRadius = 1.6,
  edgeMaxWidth = 1,
  labelColor = "hsl(var(--primary-foreground))",
}: PassNetworkLayerProps) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  return (
    <g pointerEvents="none">
      <g>
        {edges.map((e) => {
          const a = nodeMap.get(e.fromId);
          const b = nodeMap.get(e.toId);
          if (!a || !b) return null;
          const w = Math.max(0, Math.min(1, e.weight ?? 0.5)) * edgeMaxWidth;
          return (
            <line
              key={e.id}
              x1={toPitchX(a.x)}
              y1={toPitchY(a.y)}
              x2={toPitchX(b.x)}
              y2={toPitchY(b.y)}
              stroke={edgeColor}
              strokeWidth={Math.max(0.15, w)}
              opacity={0.6}
            />
          );
        })}
      </g>
      <g>
        {nodes.map((n) => {
          const r = n.size ?? nodeRadius;
          return (
            <g key={n.id}>
              <circle cx={toPitchX(n.x)} cy={toPitchY(n.y)} r={r} fill={nodeColor} />
              {n.label ? (
                <text
                  x={toPitchX(n.x)}
                  y={toPitchY(n.y)}
                  fill={labelColor}
                  fontSize={r * 0.9}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontWeight={600}
                >
                  {n.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
    </g>
  );
}
