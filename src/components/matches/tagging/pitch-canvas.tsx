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
}: {
  start?: PitchPoint | null;
  end?: PitchPoint | null;
  onStartPick?: (p: PitchPoint) => void;
  onEndPick?: (p: PitchPoint) => void;
  needsStart?: boolean;
  needsEnd?: boolean;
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
        "bg-gradient-to-r from-emerald-800 via-emerald-700 to-emerald-800"
      )}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full text-white/60">
        <rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <line x1="50" y1="0.5" x2="50" y2="99.5" stroke="currentColor" strokeWidth="0.3" />
        <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <rect x="0.5"  y="21" width="16" height="58" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <rect x="83.5" y="21" width="16" height="58" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <rect x="0.5"  y="36" width="6" height="28" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <rect x="93.5" y="36" width="6" height="28" fill="none" stroke="currentColor" strokeWidth="0.3" />
      </svg>

      {start && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${start.x}%`, top: `${start.y}%` }}>
          <div className="h-3 w-3 rounded-full bg-yellow-400 ring-2 ring-black/40" />
        </div>
      )}
      {end && (
        <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${end.x}%`, top: `${end.y}%` }}>
          <div className="h-3 w-3 rounded-full bg-red-400 ring-2 ring-black/40" />
        </div>
      )}
      {start && end && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="white" strokeWidth="0.4" strokeDasharray="1,1" opacity="0.7" />
        </svg>
      )}

      <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white">
        {needsStart && !start ? "Click START location" : needsEnd && !end ? "Click END location" : "Click to reset"}
      </div>
    </div>
  );
}
