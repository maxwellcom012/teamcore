import { useEffect, useRef, useState } from "react";

// Live telestrator: glowing strokes that fade away on their own. Purely transient —
// never saved to the board, so presenting cannot change the tactics document.
const FADE_MS = 1600;
type Stroke = { pts: { x: number; y: number }[]; end: number | null };

export function LaserLayer({ svgRef, x, y, w, h }: { svgRef: React.RefObject<SVGSVGElement | null>; x: number; y: number; w: number; h: number }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [now, setNow] = useState(0);
  const active = useRef<Stroke | null>(null);

  useEffect(() => {
    if (!strokes.length) return;
    let raf = 0;
    const tick = () => {
      const t = performance.now();
      setNow(t);
      setStrokes((s) => {
        const keep = s.filter((k) => k.end === null || t - k.end < FADE_MS);
        return keep.length === s.length ? s : keep;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [strokes.length]);

  const pt = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const finish = () => { if (active.current) { active.current.end = performance.now(); active.current = null; setStrokes((s) => [...s]); } };

  return (
    <g data-testid="laser-layer">
      <defs>
        <filter id="laser-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="0.7" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {strokes.map((s, i) => {
        const o = s.end === null ? 1 : Math.max(0, 1 - (now - s.end) / FADE_MS);
        const d = s.pts.map((p, j) => `${j ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ");
        const last = s.pts[s.pts.length - 1];
        return (
          <g key={i} opacity={o} filter="url(#laser-glow)" pointerEvents="none">
            <path d={d} fill="none" stroke="#ff2d55" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round" />
            <path d={d} fill="none" stroke="#fff" strokeWidth={0.35} strokeLinecap="round" strokeLinejoin="round" />
            {last && s.end === null && <circle cx={last.x} cy={last.y} r={1.1} fill="#fff" stroke="#ff2d55" strokeWidth={0.5} />}
          </g>
        );
      })}
      <rect x={x} y={y} width={w} height={h} fill="transparent" style={{ cursor: "crosshair", touchAction: "none" }}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          const p = pt(e); if (!p) return;
          const s: Stroke = { pts: [p], end: null };
          active.current = s; setStrokes((k) => [...k, s]);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          const s = active.current; const p = pt(e); if (!s || !p) return;
          s.pts.push(p); setStrokes((k) => [...k]);
        }}
        onPointerUp={(e) => { e.stopPropagation(); finish(); }}
        onPointerCancel={finish}
      />
    </g>
  );
}
