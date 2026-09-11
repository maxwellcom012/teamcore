// Transition maps — presentation only. Every value arrives already computed by
// @/lib/team-transitions.
//
// Coordinate note: the Sequence Engine works in the normalized portrait frame
// (y = length toward our attack, x = width). The shared landscape pitch canvas
// expects length on the horizontal axis, so the two axes are swapped here at
// draw time only. No coordinate is stored, mirrored or re-normalized.

import type {
  AttackingTransitionRow,
  DefensiveTransitionRow,
  TransitionPoint,
} from "@/lib/team-transitions";
import { Empty, PitchFrame, px } from "@/components/team-passing/passing-primitives";

const GOAL = "#22c55e";
const SHOT = "#f59e0b";
const BOX = "#38bdf8";
const FINAL_THIRD = "#a78bfa";
const PLAIN = "#94a3b8";
const LOSS = "#ef4444";
const RECOVERED = "#22c55e";
const CONCEDED = "#b91c1c";
const NOTHING = "#94a3b8";

/** Screen position of an engine-frame point on the landscape canvas. */
const sx = (p: TransitionPoint) => px(p.y);
const sy = (p: TransitionPoint) => p.x;

function attackTone(r: AttackingTransitionRow): string {
  if (r.goals > 0) return GOAL;
  if (r.shots > 0) return SHOT;
  if (r.boxEntry === true) return BOX;
  if (r.reachedFinalThird === true) return FINAL_THIRD;
  return PLAIN;
}

function defenceTone(r: DefensiveTransitionRow): string {
  if (r.concededLinked) return CONCEDED;
  if (r.recovered) return RECOVERED;
  if (r.defensiveActions > 0) return LOSS;
  return NOTHING;
}

/** Where we win the ball back, coloured by how far that transition travelled. */
export function TransitionStartMap({
  rows,
  emptyText,
}: {
  rows: readonly AttackingTransitionRow[];
  emptyText: string;
}) {
  const drawable = rows.filter((r) => r.start);
  if (drawable.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      {drawable.map((r) => {
        const color = attackTone(r);
        return (
          <circle
            key={r.sequenceId}
            cx={sx(r.start!)}
            cy={sy(r.start!)}
            r={r.goals > 0 ? 1.9 : r.shots > 0 ? 1.6 : 1.15}
            fill={color}
            fillOpacity={0.55}
            stroke={color}
            strokeWidth={0.4}
          />
        );
      })}
    </PitchFrame>
  );
}

/** Regain → final ball position, one thin arrow per transition. */
export function TransitionProgressionMap({
  rows,
  emptyText,
}: {
  rows: readonly AttackingTransitionRow[];
  emptyText: string;
}) {
  const drawable = rows.filter((r) => r.start && r.end);
  if (drawable.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      <defs>
        <marker
          id="transition-arrow"
          viewBox="0 0 10 10"
          refX="7"
          refY="5"
          markerWidth="3"
          markerHeight="3"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 7 5 L 0 8.5" fill="none" stroke="currentColor" strokeWidth={1.6} />
        </marker>
      </defs>
      {drawable.map((r) => {
        const color = attackTone(r);
        return (
          <line
            key={r.sequenceId}
            x1={sx(r.start!)}
            y1={sy(r.start!)}
            x2={sx(r.end!)}
            y2={sy(r.end!)}
            stroke={color}
            strokeWidth={0.4}
            strokeLinecap="round"
            opacity={0.8}
            markerEnd="url(#transition-arrow)"
            style={{ color }}
          />
        );
      })}
    </PitchFrame>
  );
}

/** Where our possession was lost, coloured by what was tagged next. */
export function TransitionLossMap({
  rows,
  emptyText,
}: {
  rows: readonly DefensiveTransitionRow[];
  emptyText: string;
}) {
  const drawable = rows.filter((r) => r.loss);
  if (drawable.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      {drawable.map((r) => {
        const color = defenceTone(r);
        return (
          <circle
            key={r.sequenceId}
            cx={sx(r.loss!)}
            cy={sy(r.loss!)}
            r={r.concededLinked ? 2 : 1.15}
            fill={r.recovered ? color : "none"}
            fillOpacity={0.5}
            stroke={color}
            strokeWidth={0.45}
          />
        );
      })}
    </PitchFrame>
  );
}

export function MapLegend({ items, note }: { items: { label: string; color: string }[]; note?: string }) {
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

export const ATTACK_LEGEND = [
  { label: "Goal", color: GOAL },
  { label: "Shot", color: SHOT },
  { label: "Box entry", color: BOX },
  { label: "Final-third entry", color: FINAL_THIRD },
  { label: "No entry tagged", color: PLAIN },
];

export const DEFENCE_LEGEND = [
  { label: "Ball recovered", color: RECOVERED },
  { label: "Goal conceded", color: CONCEDED },
  { label: "Defensive action only", color: LOSS },
  { label: "Nothing tagged after", color: NOTHING },
];
