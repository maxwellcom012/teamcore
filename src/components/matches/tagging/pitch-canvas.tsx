import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Grid3X3, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "@/lib/utils";

export type PitchPoint = { x: number; y: number };
export type SnapPoint = PitchPoint & { label?: string };

// IMPORTANT — coordinate contract (unchanged):
// Picks and children are expressed in the historical 0-100 x / 0-100 y space.
// x = 0 own goal line ... x = 100 opponent goal line, y = 0 top ... y = 100 bottom.
// Only the *drawing* of the markings changed: they are rendered in a 150x100
// aspect-corrected space (the container is 3:2) so circles and arcs are not
// squashed. Stored event coordinates are never rescaled or re-projected.

const MARK_W = 150; // aspect-corrected drawing width (1.5 x height)
const MARK_H = 100;
const px = (xPct: number) => (xPct / 100) * MARK_W;
const py = (yPct: number) => (yPct / 100) * MARK_H;

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const DRAG_THRESHOLD_PCT = 2.5;

const LINE = "rgba(255,255,255,0.55)";

function zoneLabel(p: PitchPoint): string {
  const third = p.x < 33.3 ? "Defensive third" : p.x < 66.6 ? "Middle third" : "Final third";
  const channel =
    p.y < 20
      ? "right wing"
      : p.y < 40
        ? "right half-space"
        : p.y < 60
          ? "centre"
          : p.y < 80
            ? "left half-space"
            : "left wing";
  return `${third} · ${channel}`;
}

function PitchMarkings({ showZones }: { showZones: boolean }) {
  const cx = MARK_W / 2;
  const cy = MARK_H / 2;
  const penDepth = px(16.5 / 1.05); // 16.5 m of 105 m
  const penHalf = py((40.3 / 68) * 100) / 2;
  const goalDepth = px(5.5 / 1.05);
  const goalHalf = py((18.32 / 68) * 100) / 2;
  const spot = px(11 / 1.05);
  const circleR = py((9.15 / 68) * 100);
  const arcR = circleR;
  const cornerR = px(1 / 1.05);

  return (
    <svg
      viewBox={`0 0 ${MARK_W} ${MARK_H}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {showZones && (
        <g stroke="rgba(255,255,255,0.16)" strokeWidth={0.35} strokeDasharray="2 2">
          {[33.3, 66.6].map((v) => (
            <line key={`t${v}`} x1={px(v)} y1={0} x2={px(v)} y2={MARK_H} />
          ))}
          {[20, 40, 60, 80].map((v) => (
            <line key={`c${v}`} x1={0} y1={py(v)} x2={MARK_W} y2={py(v)} />
          ))}
        </g>
      )}

      <g fill="none" stroke={LINE} strokeWidth={0.45}>
        <rect x={0.4} y={0.4} width={MARK_W - 0.8} height={MARK_H - 0.8} />
        <line x1={cx} y1={0.4} x2={cx} y2={MARK_H - 0.4} />
        <circle cx={cx} cy={cy} r={circleR} />

        {/* penalty + goal areas */}
        <rect x={0.4} y={cy - penHalf} width={penDepth} height={penHalf * 2} />
        <rect x={MARK_W - 0.4 - penDepth} y={cy - penHalf} width={penDepth} height={penHalf * 2} />
        <rect x={0.4} y={cy - goalHalf} width={goalDepth} height={goalHalf * 2} />
        <rect
          x={MARK_W - 0.4 - goalDepth}
          y={cy - goalHalf}
          width={goalDepth}
          height={goalHalf * 2}
        />

        {/* penalty arcs (D) */}
        <path d={`M ${penDepth} ${cy - arcR * 0.72} A ${arcR} ${arcR} 0 0 1 ${penDepth} ${cy + arcR * 0.72}`} />
        <path
          d={`M ${MARK_W - penDepth} ${cy - arcR * 0.72} A ${arcR} ${arcR} 0 0 0 ${MARK_W - penDepth} ${cy + arcR * 0.72}`}
        />

        {/* corner arcs */}
        <path d={`M 0.4 ${cornerR} A ${cornerR} ${cornerR} 0 0 0 ${cornerR} 0.4`} />
        <path d={`M ${MARK_W - cornerR} 0.4 A ${cornerR} ${cornerR} 0 0 0 ${MARK_W - 0.4} ${cornerR}`} />
        <path d={`M 0.4 ${MARK_H - cornerR} A ${cornerR} ${cornerR} 0 0 1 ${cornerR} ${MARK_H - 0.4}`} />
        <path
          d={`M ${MARK_W - cornerR} ${MARK_H - 0.4} A ${cornerR} ${cornerR} 0 0 1 ${MARK_W - 0.4} ${MARK_H - cornerR}`}
        />

        {/* goal frames */}
        <rect x={-1.6} y={cy - goalHalf * 0.42} width={1.6} height={goalHalf * 0.84} />
        <rect x={MARK_W} y={cy - goalHalf * 0.42} width={1.6} height={goalHalf * 0.84} />
      </g>

      <g fill={LINE}>
        <circle cx={cx} cy={cy} r={0.6} />
        <circle cx={spot} cy={cy} r={0.6} />
        <circle cx={MARK_W - spot} cy={cy} r={0.6} />
      </g>
    </svg>
  );
}

export function PitchCanvas({
  start,
  end,
  onStartPick,
  onEndPick,
  needsStart,
  needsEnd,
  lockStart = false,
  snapPoints,
  attackDirection = "right",
  children,
}: {
  start?: PitchPoint | null;
  end?: PitchPoint | null;
  onStartPick?: (p: PitchPoint) => void;
  onEndPick?: (p: PitchPoint) => void;
  needsStart?: boolean;
  needsEnd?: boolean;
  /** Keep an inherited receive point fixed while drawing the next chain action. */
  lockStart?: boolean;
  /** Optional lineup positions the end point can snap onto (display aid only). */
  snapPoints?: SnapPoint[];
  /**
   * Which way we attack in the period being tagged. DISPLAY ONLY: when we
   * attack left the pitch is mirrored on screen so the opponent goal is on the
   * left, while picks and children keep the unchanged stored contract
   * (x = 0 own goal ... x = 100 opponent goal).
   */
  attackDirection?: "left" | "right";
  children?: React.ReactNode;
}) {
  const flipX = attackDirection === "left";
  /** stored x -> screen x */
  const sx = useCallback((x: number) => (flipX ? 100 - x : x), [flipX]);
  const ref = useRef<HTMLDivElement>(null);
  const [showZones, setShowZones] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState<PitchPoint | null>(null);
  const [drag, setDrag] = useState<{ from: PitchPoint; to: PitchPoint } | null>(null);
  const downRef = useRef<{ p: PitchPoint; panning: boolean; ox: number; oy: number; cx: number; cy: number } | null>(
    null,
  );
  const zoomRef = useRef({ zoom, offset });
  zoomRef.current = { zoom, offset };

  const round1 = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;

  const toPct = useCallback((clientX: number, clientY: number): PitchPoint => {
    const r = ref.current!.getBoundingClientRect();
    const { zoom: z, offset: o } = zoomRef.current;
    const lx = (clientX - r.left - o.x) / z;
    const ly = (clientY - r.top - o.y) / z;
    const rawX = round1((lx / r.width) * 100);
    // Mirror back into the stored contract so persisted coordinates never change.
    return { x: flipX ? round1(100 - rawX) : rawX, y: round1((ly / r.height) * 100) };
  }, [flipX]);

  const snap = useCallback(
    (p: PitchPoint): PitchPoint => {
      if (!snapPoints?.length) return p;
      let best: SnapPoint | null = null;
      let bestD = Infinity;
      for (const s of snapPoints) {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best && bestD <= 4 ? { x: best.x, y: best.y } : p;
    },
    [snapPoints],
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const zoomAt = useCallback((next: number, cx: number, cy: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const { zoom: z, offset: o } = zoomRef.current;
    const target = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    const k = target / z;
    const pxr = cx - r.left;
    const pyr = cy - r.top;
    const nx = pxr - (pxr - o.x) * k;
    const ny = pyr - (pyr - o.y) * k;
    const maxX = 0;
    const maxY = 0;
    const minX = r.width - r.width * target;
    const minY = r.height - r.height * target;
    setZoom(target);
    setOffset({
      x: Math.min(maxX, Math.max(minX, nx)),
      y: Math.min(maxY, Math.max(minY, ny)),
    });
  }, []);

  // Native, non-passive wheel listener so the page never scrolls behind the pitch.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomAt(zoomRef.current.zoom * Math.exp(-dy * 0.0018), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  function commitClick(p: PitchPoint) {
    if (needsStart && !start) onStartPick?.(p);
    else if (needsEnd && !end) onEndPick?.(snap(p));
    else if (needsStart) onStartPick?.(p);
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!ref.current) return;
    const panning = e.button === 1 || e.ctrlKey || e.metaKey || e.altKey;
    const p = toPct(e.clientX, e.clientY);
    downRef.current = {
      p,
      panning,
      ox: zoomRef.current.offset.x,
      oy: zoomRef.current.offset.y,
      cx: e.clientX,
      cy: e.clientY,
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!ref.current) return;
    const p = toPct(e.clientX, e.clientY);
    setHover(p);
    const d = downRef.current;
    if (!d) return;
    if (d.panning) {
      const r = ref.current.getBoundingClientRect();
      const z = zoomRef.current.zoom;
      const nx = d.ox + (e.clientX - d.cx);
      const ny = d.oy + (e.clientY - d.cy);
      setOffset({
        x: Math.min(0, Math.max(r.width - r.width * z, nx)),
        y: Math.min(0, Math.max(r.height - r.height * z, ny)),
      });
      return;
    }
    if (needsEnd && Math.hypot(p.x - d.p.x, p.y - d.p.y) > DRAG_THRESHOLD_PCT) {
      setDrag({ from: lockStart && start ? start : d.p, to: snap(p) });
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const d = downRef.current;
    downRef.current = null;
    if (!d) return;
    if (d.panning) {
      setDrag(null);
      return;
    }
    const p = toPct(e.clientX, e.clientY);
    const moved = Math.hypot(p.x - d.p.x, p.y - d.p.y);
    if (needsEnd && moved > DRAG_THRESHOLD_PCT) {
      // One-gesture tagging: press at start, release at end.
      if (!lockStart || !start) onStartPick?.(d.p);
      onEndPick?.(snap(p));
    } else {
      // A point-only action (throw-in, recovery, …) has nothing to drag: a small
      // hand tremor must never swallow the tag, so the press point is used.
      commitClick(d.p);
    }
    setDrag(null);
  }

  // Esc cancels an in-progress drag preview; right-click never opens the menu.
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        downRef.current = null;
        setDrag(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hint = useMemo(() => {
    if (needsStart && !start) return "Click to place START — or drag from start to end";
    if (needsEnd && !end) return "Click to place END";
    return "Click again to reset";
  }, [needsStart, needsEnd, start, end]);

  const preview = drag ?? (start && end ? { from: start, to: end } : null);

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => {
        setHover(null);
        downRef.current = null;
        setDrag(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        downRef.current = null;
        setDrag(null);
      }}
      className={cn(
        "relative aspect-[3/2] w-full touch-none cursor-crosshair select-none overflow-hidden rounded-md border",
        "bg-[#1f6b46]",
      )}
    >
      {/* mow bands */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.9) 0 5%, rgba(0,0,0,0) 5% 10%)",
        }}
      />

      <div
        className="absolute inset-0 origin-top-left"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
      >
        <PitchMarkings showZones={showZones} />

        {children}

        {snapPoints?.length && (needsEnd || needsStart) ? (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {snapPoints.map((s, i) => (
              <circle
                key={`${s.x}-${s.y}-${i}`}
                cx={sx(s.x)}
                cy={s.y}
                r={0.7}
                fill="rgba(255,255,255,0.35)"
              />
            ))}
          </svg>
        ) : null}

        {preview && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line
              x1={sx(preview.from.x)}
              y1={preview.from.y}
              x2={sx(preview.to.x)}
              y2={preview.to.y}
              stroke="white"
              strokeWidth={0.4}
              strokeDasharray="1.5 1"
              opacity={0.9}
            />
          </svg>
        )}

        {start && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${sx(start.x)}%`, top: `${start.y}%` }}
          >
            <div className="h-2.5 w-2.5 rounded-full bg-red-500 ring-1 ring-white" />
          </div>
        )}
        {(end ?? drag?.to) && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${sx((end ?? drag!.to).x)}%`, top: `${(end ?? drag!.to).y}%` }}
          >
            <div className="h-2.5 w-2.5 rounded-full bg-yellow-400 ring-1 ring-black/70" />
          </div>
        )}
      </div>

      {/* Hint + live cursor readout */}
      <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-2 rounded bg-black/55 px-2 py-1 text-[10px] text-white">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-500 ring-1 ring-white" /> Start
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-yellow-400 ring-1 ring-black/70" /> End
        </span>
        <span className="border-l border-white/30 pl-2 font-medium">{hint}</span>
        <span className="border-l border-white/30 pl-2 font-medium">
          We attack {flipX ? "\u2190" : "\u2192"}
        </span>
      </div>

      {hover && (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/55 px-2 py-1 text-[10px] tabular-nums text-white">
          {zoneLabel(hover)} · x {hover.x} / y {hover.y}
        </div>
      )}

      {/* View controls */}
      <div className="absolute right-2 top-2 flex items-center gap-1">
        <button
          type="button"
          title="Show tactical zones"
          aria-pressed={showZones}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setShowZones((v) => !v);
          }}
          className={cn(
            "rounded bg-black/55 p-1 text-white hover:bg-black/75",
            showZones && "bg-white/85 text-black hover:bg-white",
          )}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Zoom in"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const r = ref.current!.getBoundingClientRect();
            zoomAt(zoomRef.current.zoom * 1.4, r.left + r.width / 2, r.top + r.height / 2);
          }}
          className="rounded bg-black/55 p-1 text-white hover:bg-black/75"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Zoom out"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const r = ref.current!.getBoundingClientRect();
            zoomAt(zoomRef.current.zoom / 1.4, r.left + r.width / 2, r.top + r.height / 2);
          }}
          className="rounded bg-black/55 p-1 text-white hover:bg-black/75"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Reset view"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            resetView();
          }}
          className="rounded bg-black/55 p-1 text-white hover:bg-black/75"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
