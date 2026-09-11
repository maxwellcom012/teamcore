// Set-piece and goalkeeper maps — presentation only. Every point arrives
// already computed and already oriented by @/lib/team-set-pieces (our attack
// runs towards x = 100), so nothing is mirrored or re-normalized here.

import type { DeliveryPoint } from "@/lib/team-set-pieces";
import { Empty, PitchFrame, px } from "@/components/team-passing/passing-primitives";

const WON = "#22c55e";
const LOST = "#ef4444";
const UNTAGGED = "#94a3b8";
const DELIVERY = "#38bdf8";
const SAVE = "#f59e0b";

const tone = (p: DeliveryPoint) => (p.won === true ? WON : p.won === false ? LOST : UNTAGGED);

export const RESULT_LEGEND = [
  { label: "Result tagged as won", color: WON },
  { label: "Result tagged as lost", color: LOST },
  { label: "Result not tagged", color: UNTAGGED },
];

export const DELIVERY_LEGEND = [
  ...RESULT_LEGEND,
  { label: "Delivery target (when tagged)", color: DELIVERY },
];

export function MapLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Where a restart was taken, coloured by its tagged result. */
export function SetPieceLocationMap({
  points,
  emptyText,
}: {
  points: readonly DeliveryPoint[];
  emptyText: string;
}) {
  if (points.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      {points.map((p) => (
        <circle
          key={p.id}
          cx={px(p.x)}
          cy={p.y}
          r={1.3}
          fill={tone(p)}
          fillOpacity={0.55}
          stroke={tone(p)}
          strokeWidth={0.4}
        />
      ))}
    </PitchFrame>
  );
}

/**
 * Restart to its tagged delivery target. Deliveries without an end point are
 * drawn as a plain start marker — the target is never estimated.
 */
export function DeliveryMap({
  points,
  emptyText,
}: {
  points: readonly DeliveryPoint[];
  emptyText: string;
}) {
  if (points.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      <defs>
        <marker
          id="sp-arrow"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="4"
          markerHeight="4"
          orient="auto"
        >
          <path d="M0,1 L7,4 L0,7 z" fill={DELIVERY} />
        </marker>
      </defs>
      {points.map((p) =>
        p.endX != null && p.endY != null ? (
          <line
            key={`l-${p.id}`}
            x1={px(p.x)}
            y1={p.y}
            x2={px(p.endX)}
            y2={p.endY}
            stroke={tone(p)}
            strokeWidth={0.35}
            strokeOpacity={0.75}
            markerEnd="url(#sp-arrow)"
          />
        ) : null,
      )}
      {points.map((p) => (
        <circle
          key={`s-${p.id}`}
          cx={px(p.x)}
          cy={p.y}
          r={1}
          fill={tone(p)}
          fillOpacity={0.7}
        />
      ))}
    </PitchFrame>
  );
}

/** Where our keeper made each tagged save. */
export function SaveMap({
  points,
  emptyText,
}: {
  points: readonly DeliveryPoint[];
  emptyText: string;
}) {
  if (points.length === 0) return <Empty>{emptyText}</Empty>;
  return (
    <PitchFrame>
      {points.map((p) =>
        p.endX != null && p.endY != null ? (
          <line
            key={`o-${p.id}`}
            x1={px(p.endX)}
            y1={p.endY}
            x2={px(p.x)}
            y2={p.y}
            stroke={SAVE}
            strokeWidth={0.3}
            strokeOpacity={0.5}
          />
        ) : null,
      )}
      {points.map((p) => (
        <circle
          key={p.id}
          cx={px(p.x)}
          cy={p.y}
          r={1.4}
          fill={SAVE}
          fillOpacity={0.55}
          stroke={SAVE}
          strokeWidth={0.4}
        />
      ))}
    </PitchFrame>
  );
}

export const SAVE_LEGEND = [
  { label: "Save location", color: SAVE },
  { label: "Shot origin (only when tagged)", color: SAVE },
];
