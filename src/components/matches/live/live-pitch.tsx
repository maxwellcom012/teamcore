import { useRef } from "react";
import { cn } from "@/lib/utils";
import {
  CHANNEL_LABELS,
  channelFromY,
  type LiveChannel,
  type LiveEventRow,
  type LiveSetupPosition,
} from "@/lib/matches/live-analysis.shared";

export type LivePoint = { x: number; y: number };

/**
 * Live pitch: 5 tactical channels, our XI, and the tagged live events.
 * Clicking anywhere returns that exact point — event locations are never
 * inferred from a player's setup position.
 */
export function LivePitch({
  positions,
  events,
  pendingPoint,
  selectedPlayerId,
  onPick,
  onPlayerClick,
  className,
}: {
  positions: LiveSetupPosition[];
  events: LiveEventRow[];
  pendingPoint?: LivePoint | null;
  selectedPlayerId?: string | null;
  onPick?: (p: LivePoint & { channel: LiveChannel }) => void;
  onPlayerClick?: (playerId: string) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function handleClick(e: React.MouseEvent) {
    if (!ref.current || !onPick) return;
    const r = ref.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    const rx = Math.round(x * 10) / 10;
    const ry = Math.round(y * 10) / 10;
    onPick({ x: rx, y: ry, channel: channelFromY(ry) });
  }

  return (
    <div
      ref={ref}
      onClick={handleClick}
      className={cn(
        "relative aspect-[3/2] w-full select-none overflow-hidden rounded-lg border",
        "bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900",
        onPick && "cursor-crosshair",
        className,
      )}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full text-white/55"
      >
        {[20, 40, 60, 80].map((y) => (
          <line
            key={y}
            x1="0"
            y1={y}
            x2="100"
            y2={y}
            stroke="currentColor"
            strokeWidth="0.2"
            strokeDasharray="1.5 1.5"
            opacity="0.5"
          />
        ))}
        <rect
          x="0.5"
          y="0.5"
          width="99"
          height="99"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.35"
        />
        <line x1="50" y1="0.5" x2="50" y2="99.5" stroke="currentColor" strokeWidth="0.35" />
        <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.35" />
        <rect
          x="0.5"
          y="21"
          width="16"
          height="58"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.35"
        />
        <rect
          x="83.5"
          y="21"
          width="16"
          height="58"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.35"
        />
        <rect
          x="0.5"
          y="36"
          width="6"
          height="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.35"
        />
        <rect
          x="93.5"
          y="36"
          width="6"
          height="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.35"
        />
      </svg>

      {(
        [
          "left_wide",
          "left_half_space",
          "central",
          "right_half_space",
          "right_wide",
        ] as LiveChannel[]
      ).map((ch, i) => (
        <span
          key={ch}
          className="pointer-events-none absolute left-1 text-[9px] font-semibold uppercase tracking-wide text-white/45"
          style={{ top: `${i * 20 + 1}%` }}
        >
          {CHANNEL_LABELS[ch]}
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
        />
      ))}

      {positions.map((p) => (
        <button
          key={p.code}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (p.player_id) onPlayerClick?.(p.player_id);
          }}
          className={cn(
            "absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] font-bold shadow",
            selectedPlayerId && p.player_id === selectedPlayerId
              ? "border-white bg-white text-emerald-900 ring-2 ring-white"
              : "border-white/70 bg-emerald-950/80 text-white",
          )}
          style={{ left: `${p.x}%`, top: `${p.y}%` }}
          title={p.label}
        >
          {p.label.slice(0, 3)}
        </button>
      ))}

      {pendingPoint && (
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full bg-yellow-300 ring-2 ring-black/50"
          style={{ left: `${pendingPoint.x}%`, top: `${pendingPoint.y}%` }}
        />
      )}
    </div>
  );
}
