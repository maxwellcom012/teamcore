// Zoom + pan controller. Owns the SVG viewBox as component state. Wheel
// zooms toward the cursor; drag pans; toolbar exposes fit/reset/step.
// No external library — plain refs + pointer events.
//
// Coordinate system: user-space is 150 x 100 (attacking to the right). A
// "base" rectangle (see pitch-frames.ts) selects which part of that space
// the stage frames — full pitch, attacking half or penalty area — and all
// zoom/pan clamping happens inside that rectangle.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PITCH_FRAMES } from "./pitch-frames";

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL = PITCH_FRAMES.full.rect;
const MIN_W = 14; // deepest zoom in

interface ViewportCtx {
  view: ViewBox;
  base: ViewBox;
  setBase: (v: ViewBox) => void;
  zoomAt: (clientX: number, clientY: number, factor: number, svgRect: DOMRect) => void;
  pan: (dx: number, dy: number, svgRect: DOMRect) => void;
  reset: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setView: (v: ViewBox) => void;
}

const Ctx = createContext<ViewportCtx | null>(null);

export function useMapViewport(): ViewportCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMapViewport must be used inside <MapViewport>");
  return v;
}

export function MapViewportProvider({ children }: { children: ReactNode }) {
  const [base, setBaseState] = useState<ViewBox>(FULL);
  const [view, setView] = useState<ViewBox>(FULL);

  const setBase = useCallback((v: ViewBox) => {
    setBaseState((prev) =>
      prev.x === v.x && prev.y === v.y && prev.w === v.w && prev.h === v.h ? prev : v,
    );
    setView((prev) =>
      prev.x === v.x && prev.y === v.y && prev.w === v.w && prev.h === v.h ? prev : v,
    );
  }, []);

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number, rect: DOMRect) => {
      setView((v) => {
        const nw = clamp(v.w * factor, Math.min(MIN_W, base.w), base.w);
        const nh = nw * (base.h / base.w);
        const px = (clientX - rect.left) / rect.width;
        const py = (clientY - rect.top) / rect.height;
        const cx = v.x + px * v.w;
        const cy = v.y + py * v.h;
        return {
          x: clamp(cx - px * nw, base.x, base.x + base.w - nw),
          y: clamp(cy - py * nh, base.y, base.y + base.h - nh),
          w: nw,
          h: nh,
        };
      });
    },
    [base],
  );

  const pan = useCallback(
    (dx: number, dy: number, rect: DOMRect) => {
      setView((v) => {
        const kx = (dx / rect.width) * v.w;
        const ky = (dy / rect.height) * v.h;
        return {
          ...v,
          x: clamp(v.x - kx, base.x, base.x + base.w - v.w),
          y: clamp(v.y - ky, base.y, base.y + base.h - v.h),
        };
      });
    },
    [base],
  );

  const zoomIn = useCallback(() => setView((v) => centeredZoom(v, 0.8, base)), [base]);
  const zoomOut = useCallback(() => setView((v) => centeredZoom(v, 1.25, base)), [base]);
  const reset = useCallback(() => setView(base), [base]);

  const value = useMemo<ViewportCtx>(
    () => ({ view, base, setBase, zoomAt, pan, reset, zoomIn, zoomOut, setView }),
    [view, base, setBase, zoomAt, pan, reset, zoomIn, zoomOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function centeredZoom(v: ViewBox, factor: number, base: ViewBox): ViewBox {
  const nw = clamp(v.w * factor, Math.min(MIN_W, base.w), base.w);
  const nh = nw * (base.h / base.w);
  const cx = v.x + v.w / 2;
  const cy = v.y + v.h / 2;
  return {
    x: clamp(cx - nw / 2, base.x, base.x + base.w - nw),
    y: clamp(cy - nh / 2, base.y, base.y + base.h - nh),
    w: nw,
    h: nh,
  };
}
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

/** Attaches wheel + drag handlers to a wrapping div and forwards the ref. */
export function useViewportPointerHandlers() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const vp = useMapViewport();

  const onWheel = (e: React.WheelEvent) => {
    if (!wrapRef.current) return;
    e.preventDefault();
    const rect = wrapRef.current.getBoundingClientRect();
    const factor = e.deltaY > 0 ? 1.15 : 0.87;
    vp.zoomAt(e.clientX, e.clientY, factor, rect);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current || !wrapRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    vp.pan(dx, dy, wrapRef.current.getBoundingClientRect());
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  return {
    wrapRef,
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
  };
}
