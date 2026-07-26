// Zoom + pan controller. Owns the SVG viewBox as component state. Wheel
// zooms toward the cursor; drag pans; toolbar exposes fit/reset/step.
// No external library — plain refs + pointer events.
//
// Coordinate system: user-space viewBox is 150 x 100 so the on-screen
// aspect ratio (3:2) matches 1:1 with viewBox units. This eliminates the
// horizontal stretching that previously distorted circles / arrowheads
// drawn on top of the pitch. Every layer multiplies event x-coords by
// 1.5 (SX) when placing them in this space; event y-coords stay 0-100.

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PITCH_W = 150;
const PITCH_H = 100;
const ASPECT = PITCH_H / PITCH_W; // 2/3
const DEFAULT_VIEW: ViewBox = { x: 0, y: 0, w: PITCH_W, h: PITCH_H };
const MIN_W = 18; // ~8x zoom in
const MAX_W = PITCH_W;

interface ViewportCtx {
  view: ViewBox;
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
  const [view, setView] = useState<ViewBox>(DEFAULT_VIEW);

  const zoomAt = useCallback((clientX: number, clientY: number, factor: number, rect: DOMRect) => {
    setView((v) => {
      const nw = Math.min(MAX_W, Math.max(MIN_W, v.w * factor));
      const nh = nw * ASPECT;
      // Point under cursor stays put.
      const px = (clientX - rect.left) / rect.width;
      const py = (clientY - rect.top) / rect.height;
      const cx = v.x + px * v.w;
      const cy = v.y + py * v.h;
      const nx = clamp(cx - px * nw, 0, PITCH_W - nw);
      const ny = clamp(cy - py * nh, 0, PITCH_H - nh);
      return { x: nx, y: ny, w: nw, h: nh };
    });
  }, []);

  const pan = useCallback((dx: number, dy: number, rect: DOMRect) => {
    setView((v) => {
      const kx = (dx / rect.width) * v.w;
      const ky = (dy / rect.height) * v.h;
      return {
        ...v,
        x: clamp(v.x - kx, 0, PITCH_W - v.w),
        y: clamp(v.y - ky, 0, PITCH_H - v.h),
      };
    });
  }, []);

  const zoomIn = useCallback(() => setView((v) => centeredZoom(v, 0.8)), []);
  const zoomOut = useCallback(() => setView((v) => centeredZoom(v, 1.25)), []);
  const reset = useCallback(() => setView(DEFAULT_VIEW), []);

  const value = useMemo<ViewportCtx>(
    () => ({ view, zoomAt, pan, reset, zoomIn, zoomOut, setView }),
    [view, zoomAt, pan, reset, zoomIn, zoomOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function centeredZoom(v: ViewBox, factor: number): ViewBox {
  const nw = clamp(v.w * factor, MIN_W, MAX_W);
  const nh = nw * ASPECT;
  const cx = v.x + v.w / 2;
  const cy = v.y + v.h / 2;
  return {
    x: clamp(cx - nw / 2, 0, PITCH_W - nw),
    y: clamp(cy - nh / 2, 0, PITCH_H - nh),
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
