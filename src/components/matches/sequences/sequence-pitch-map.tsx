// Sequence pitch map — draws one sequence's tagged events on the shared
// MapPitch geometry (150×100 landscape user-space). Coordinates are the raw
// stored x/y values, mirrored per period only when the match orientation
// verdict requires it — identical to the Visualization Center maps. Missing
// coordinates are skipped, never invented.

import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";
import type { MatchSequence } from "@/lib/sequences";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PITCH_W = 150;
const SCALE = PITCH_W / 100;

interface P {
  x: number;
  y: number;
}

function toPitch(
  e: OverlayEvent,
  field: "start" | "end",
  mirrored: boolean,
): P | null {
  const rawX = field === "start" ? e.x_start : e.x_end;
  const rawY = field === "start" ? e.y_start : e.y_end;
  if (rawX == null || rawY == null) return null;
  const x = mirrored ? 100 - rawX : rawX;
  const y = mirrored ? 100 - rawY : rawY;
  return { x: x * SCALE, y };
}

export function SequencePitchMap({
  sequence,
  eventsById,
  mirrored,
  selectedEventId,
  onSelectEvent,
}: {
  sequence: MatchSequence;
  eventsById: Map<string, OverlayEvent>;
  mirrored: boolean;
  selectedEventId?: string | null;
  onSelectEvent?: (id: string) => void;
}) {
  const events = sequence.event_ids
    .map((id) => eventsById.get(id))
    .filter((e): e is OverlayEvent => e != null);

  const chain: { from: P; to: P; id: string }[] = [];
  const points: { p: P; id: string }[] = [];
  for (const e of events) {
    const from = toPitch(e, "start", mirrored);
    const to = toPitch(e, "end", mirrored);
    if (from) points.push({ p: from, id: e.id });
    if (from && to) chain.push({ from, to, id: e.id });
  }

  const first = points[0]?.p;
  const lastEvent = events[events.length - 1];
  const last =
    (lastEvent ? toPitch(lastEvent, "end", mirrored) : null) ?? points[points.length - 1]?.p;

  return (
    <div
      className="relative w-full rounded-lg border p-1"
      style={{
        background:
          "radial-gradient(120% 100% at 50% 0%, var(--pitch-surface-2) 0%, var(--pitch-surface) 62%, var(--pitch-surface) 100%)",
      }}
    >
      <svg viewBox="-2 -2 154 104" className="w-full" role="img" aria-label="Sequence event map">
        <defs>
          <marker
            id="seq-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--primary)" />
          </marker>
        </defs>
        <MapPitch />
        {chain.map(({ from, to, id }) => (
          <line
            key={`c-${id}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="var(--primary)"
            strokeWidth={0.9}
            strokeLinecap="round"
            markerEnd="url(#seq-arrow)"
            opacity={selectedEventId && selectedEventId !== id ? 0.25 : 0.85}
          />
        ))}
        {points.map(({ p, id }) => (
          <circle
            key={`p-${id}`}
            cx={p.x}
            cy={p.y}
            r={selectedEventId === id ? 1.9 : 1.3}
            fill="var(--primary)"
            stroke="var(--background)"
            strokeWidth={0.4}
            opacity={selectedEventId && selectedEventId !== id ? 0.35 : 1}
            className={onSelectEvent ? "cursor-pointer" : undefined}
            onClick={onSelectEvent ? () => onSelectEvent(id) : undefined}
          />
        ))}
        {first && (
          <circle
            cx={first.x}
            cy={first.y}
            r={2.4}
            fill="none"
            stroke="var(--chart-2, hsl(160 60% 45%))"
            strokeWidth={0.7}
          />
        )}
        {last && (
          <circle
            cx={last.x}
            cy={last.y}
            r={2.4}
            fill="none"
            stroke="var(--destructive)"
            strokeWidth={0.7}
          />
        )}
      </svg>
      <div className="absolute bottom-1.5 left-2 flex items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-emerald-500" /> Start
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border border-red-500" /> End
        </span>
      </div>
    </div>
  );
}
