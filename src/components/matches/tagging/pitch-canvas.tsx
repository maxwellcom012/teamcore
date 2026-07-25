import { useRef } from "react";
import { cn } from "@/lib/utils";

export type PitchPoint = { x: number; y: number };

export function PitchCanvas({
  start,
  end,
  onStartPick,
  onEndPick,
  needsStart,
  needsEnd,
  children,
}: {
  start?: PitchPoint | null;
  end?: PitchPoint | null;
  onStartPick?: (p: PitchPoint) => void;
  onEndPick?: (p: PitchPoint) => void;
  needsStart?: boolean;
  needsEnd?: boolean;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function handleClick(e: React.MouseEvent) {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * 100 * 10) / 10;
    const y = Math.round(((e.clientY - r.top) / r.height) * 100 * 10) / 10;
    const p = { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
    if (needsStart && !start) onStartPick?.(p);
    else if (needsEnd && !end) onEndPick?.(p);
    else if (needsStart) onStartPick?.(p);
  }

  return (
    <div
      ref={ref}
      onClick={handleClick}
      className={cn(
        "relative aspect-[3/2] w-full cursor-crosshair overflow-hidden rounded-md border select-none",
        "bg-gradient-to-r from-emerald-800 via-emerald-700 to-emerald-800",
      )}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full text-white/60"
      >
        <rect
          x="0.5"
          y="0.5"
          width="99"
          height="99"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.3"
        />
        <line x1="50" y1="0.5" x2="50" y2="99.5" stroke="currentColor" strokeWidth="0.3" />
        <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <rect
          x="0.5"
          y="21"
          width="16"
          height="58"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.3"
        />
        <rect
          x="83.5"
          y="21"
          width="16"
          height="58"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.3"
        />
        <rect
          x="0.5"
          y="36"
          width="6"
          height="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.3"
        />
        <rect
          x="93.5"
          y="36"
          width="6"
          height="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.3"
        />
      </svg>

      {children}

      {start && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${start.x}%`, top: `${start.y}%` }}
        >
          <div className="h-3.5 w-3.5 rounded-full bg-red-500 ring-2 ring-white shadow-md" />
          <div className="mt-0.5 rounded bg-red-500 px-1 text-[9px] font-bold text-white shadow">
            START
          </div>
        </div>
      )}
      {end && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${end.x}%`, top: `${end.y}%` }}
        >
          <div className="h-3.5 w-3.5 rounded-full bg-yellow-400 ring-2 ring-black/70 shadow-md" />
          <div className="mt-0.5 rounded bg-yellow-400 px-1 text-[9px] font-bold text-black shadow">
            END
          </div>
        </div>
      )}
      {start && end && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <line
            x1={start.x}
            y1={start.y}
            x2={end.x}
            y2={end.y}
            stroke="white"
            strokeWidth="0.5"
            strokeDasharray="1.5,1"
            opacity="0.85"
          />
        </svg>
      )}

      {/* Legend + hint */}
      <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-2 rounded bg-black/60 px-2 py-1 text-[10px] text-white">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-500 ring-1 ring-white" />
          Start
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-yellow-400 ring-1 ring-black/70" />
          End
        </span>
        <span className="ml-1 border-l border-white/30 pl-2 font-medium">
          {needsStart && !start
            ? "Click to place START"
            : needsEnd && !end
              ? "Click to place END"
              : "Click again to reset"}
        </span>
      </div>
    </div>
  );
}
