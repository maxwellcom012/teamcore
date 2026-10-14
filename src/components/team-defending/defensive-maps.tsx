// Defensive maps — presentation only. Every value arrives already computed by
// @/lib/team-defending.

import type {
  ActionPoint,
  ChannelRow,
  ConcededGoalRow,
  ThirdRow,
} from "@/lib/team-defending";
import { CHANNELS } from "@/components/matches/maps/map-engine/channels";
import { causeColor, causeLabel } from "@/lib/matches/conceded-goal";
import { Empty, PitchFrame, px } from "@/components/team-passing/passing-primitives";

const WON = "#22c55e";
const LOST = "#ef4444";
const UNTAGGED = "#94a3b8";

/**
 * A dot per located action. Colour is the tagged result; an action whose result
 * was never tagged stays grey instead of being counted as won or lost.
 */
export function ActionPointMap({
  points,
  emptyText,
}: {
  points: readonly ActionPoint[];
  emptyText: string;
}) {
  if (points.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      {points.map((p) => {
        const color = p.won === true ? WON : p.won === false ? LOST : UNTAGGED;
        return (
          <circle
            key={p.id}
            cx={px(p.x)}
            cy={p.y}
            r={1.15}
            fill={p.won === false ? "none" : color}
            stroke={color}
            strokeWidth={0.4}
          />
        );
      })}
    </PitchFrame>
  );
}

export function ActionMapLegend({ note }: { note?: string }) {
  const items = [
    { label: "Won", color: WON },
    { label: "Lost", color: LOST },
    { label: "Result not tagged", color: UNTAGGED },
  ];
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: i.color }}
          />
          {i.label}
        </span>
      ))}
      {note ? <span>{note}</span> : null}
    </div>
  );
}

/** Defensive lanes: work, regains, losses and goals against us per channel. */
export function DefensiveChannelMap({ channels }: { channels: readonly ChannelRow[] }) {
  const max = Math.max(...channels.map((c) => c.actions), 1);
  return (
    <PitchFrame>
      {CHANNELS.map((def) => {
        const row = channels.find((c) => c.channel === def.key);
        const actions = row?.actions ?? 0;
        return (
          <g key={def.key}>
            <rect
              x={0}
              y={def.yMin}
              width={px(100)}
              height={def.yMax - def.yMin}
              fill={def.color}
              opacity={actions === 0 ? 0.04 : 0.1 + (actions / max) * 0.4}
            />
            <text x={2} y={(def.yMin + def.yMax) / 2 + 1} fontSize={3.2} fill="currentColor">
              {`${def.label} · ${actions} actions · ${row?.recoveries ?? 0} regains · ${
                row?.losses ?? 0
              } losses · ${row?.concessions ?? 0} conceded`}
            </text>
          </g>
        );
      })}
    </PitchFrame>
  );
}

/** Where we win the ball back, third by third. */
export function RecoveryThirdMap({ thirds }: { thirds: readonly ThirdRow[] }) {
  const max = Math.max(...thirds.map((t) => t.recoveries), 1);
  return (
    <PitchFrame>
      {thirds.map((t, i) => {
        const width = 100 / 3;
        const x = i * width;
        return (
          <g key={t.third}>
            <rect
              x={px(x)}
              y={0}
              width={px(width)}
              height={100}
              fill="var(--pitch-accent)"
              opacity={t.recoveries === 0 ? 0.03 : 0.1 + (t.recoveries / max) * 0.5}
            />
            <text
              x={px(x + width / 2)}
              y={48}
              textAnchor="middle"
              fontSize={5}
              fontWeight={700}
              fill="currentColor"
            >
              {t.recoveries}
            </text>
            <text
              x={px(x + width / 2)}
              y={54}
              textAnchor="middle"
              fontSize={3}
              fill="currentColor"
              opacity={0.75}
            >
              {t.label}
            </text>
            <text
              x={px(x + width / 2)}
              y={59}
              textAnchor="middle"
              fontSize={2.8}
              fill="currentColor"
              opacity={0.6}
            >
              {`${t.actions} defensive actions · ${t.losses} losses`}
            </text>
          </g>
        );
      })}
    </PitchFrame>
  );
}

/**
 * Conceded goals: the arrow runs from where the danger started to where the
 * finish came from. Goals without a tagged point are listed, not drawn.
 */
export function ConcededGoalsMap({ rows }: { rows: readonly ConcededGoalRow[] }) {
  const drawable = rows.filter((r) => r.origin || r.finish);
  if (drawable.length === 0) {
    return <Empty>No goal against us carries a tagged location.</Empty>;
  }
  return (
    <PitchFrame>
      <defs>
        {drawable.map((r) => (
          <marker
            key={`m-${r.id}`}
            id={`conceded-${r.id}`}
            markerWidth="4"
            markerHeight="4"
            refX="3"
            refY="2"
            orient="auto"
          >
            <path d="M0,0 L4,2 L0,4 z" fill={causeColor(r.cause)} />
          </marker>
        ))}
      </defs>
      {drawable.map((r) => {
        const color = causeColor(r.cause);
        const a = r.origin;
        const b = r.finish ?? r.origin!;
        return (
          <g key={r.id}>
            {a && r.finish ? (
              <line
                x1={px(a.x)}
                y1={a.y}
                x2={px(b.x)}
                y2={b.y}
                stroke={color}
                strokeWidth={0.45}
                opacity={0.85}
                markerEnd={`url(#conceded-${r.id})`}
              />
            ) : null}
            <circle cx={px(b.x)} cy={b.y} r={1.4} fill={color} />
            <text
              x={px(b.x)}
              y={b.y - 2.6}
              textAnchor="middle"
              fontSize={2.8}
              fontWeight={700}
              fill={color}
              paintOrder="stroke"
              stroke="var(--pitch-surface)"
              strokeWidth={0.8}
            >
              {`${r.minute == null ? "?" : `${r.minute}'`} · ${
                r.cause ? causeLabel(r.cause) : "Not tagged"
              }`}
            </text>
          </g>
        );
      })}
    </PitchFrame>
  );
}
