import { PitchSurface, type LivePoint } from "@/components/live-analysis/pitch-surface";
import { cn } from "@/lib/utils";
import type { LiveChannel, LiveEventRow, LiveSetupPosition } from "@/lib/live-analysis/taxonomy";

export type { LivePoint };

/**
 * Event pitch: a pure event-location surface. Clicking returns that exact
 * point — the event location is NEVER inferred from a player's setup position.
 * XI markers are shown only as faint tactical reference.
 */
export function LiveEventPitch({
  positions,
  events,
  pendingPoint,
  sequencePoints,
  onPick,
  className,
}: {
  positions: LiveSetupPosition[];
  events: LiveEventRow[];
  pendingPoint?: (LivePoint & { channel?: LiveChannel }) | null;
  sequencePoints?: { x: number; y: number; label: string }[];
  onPick?: (p: LivePoint & { channel: LiveChannel }) => void;
  className?: string;
}) {
  const chain = sequencePoints ?? [];
  return (
    <PitchSurface onPick={onPick} className={className}>
      {positions.map((p) => (
        <span
          key={p.code}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25 px-1 text-[9px] font-semibold text-white/40"
          style={{ left: `${p.x}%`, top: `${p.y}%` }}
        >
          {p.label}
        </span>
      ))}

      {events.map((ev) => (
        <div
          key={ev.id}
          className={cn(
            "pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-black/40",
            ev.phase === "offensive" ? "bg-sky-300" : "bg-orange-300",
          )}
          style={{ left: `${ev.x}%`, top: `${ev.y}%` }}
          title={`${ev.event_type} ${ev.minute}'`}
        />
      ))}

      {chain.length > 1 && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {chain.slice(1).map((p, i) => (
            <line
              key={i}
              x1={chain[i]!.x}
              y1={chain[i]!.y}
              x2={p.x}
              y2={p.y}
              stroke="#fde047"
              strokeWidth="0.5"
            />
          ))}
        </svg>
      )}

      {chain.map((p, i) => (
        <div
          key={`${p.label}-${i}`}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-yellow-300 px-1.5 py-0.5 text-[9px] font-bold text-emerald-950 ring-1 ring-black/40"
          style={{ left: `${p.x}%`, top: `${p.y}%` }}
        >
          {i + 1}. {p.label}
        </div>
      ))}

      {pendingPoint && (
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-yellow-300 ring-2 ring-black/50"
          style={{ left: `${pendingPoint.x}%`, top: `${pendingPoint.y}%` }}
        />
      )}
    </PitchSurface>
  );
}
