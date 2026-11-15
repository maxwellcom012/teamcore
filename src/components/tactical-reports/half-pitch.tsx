// Defensive half pitch (our goal at the bottom). Presentation only: points
// arrive already oriented with our goal at x = 0.
import type { ReactNode } from "react";

export interface HalfPitchPoint { key: string; x: number; y: number; tone: "goal" | "saved" | "miss" | "warn" | "info"; label?: string }

const TONE: Record<HalfPitchPoint["tone"], string> = {
  goal: "fill-destructive stroke-background",
  saved: "fill-primary stroke-background",
  miss: "fill-muted-foreground stroke-background",
  warn: "fill-accent-foreground stroke-background",
  info: "fill-secondary-foreground stroke-background",
};

// viewBox: width 68 (pitch width), height 52.5 (half length). Our goal line at y=52.5.
const toSvg = (x: number, y: number) => ({ cx: ((100 - y) / 100) * 68, cy: 52.5 - (Math.min(x, 50) / 50) * 52.5 });

export function HalfPitch({ points, children, title }: { points: HalfPitchPoint[]; children?: ReactNode; title: string }) {
  return (
    <figure className="w-full max-w-[420px] mx-auto">
      <svg viewBox="-2 -2 72 57" role="img" aria-label={title} className="w-full h-auto rounded-md bg-muted">
        <g className="fill-none stroke-muted-foreground/60" strokeWidth={0.3}>
          <rect x={0} y={0} width={68} height={52.5} />
          <rect x={13.84} y={36} width={40.32} height={16.5} />
          <rect x={24.84} y={47} width={18.32} height={5.5} />
          <path d="M 25.7 36 A 9.15 9.15 0 0 1 42.3 36" />
          <path d="M 24.85 0 A 9.15 9.15 0 0 0 43.15 0" />
          <rect x={30.34} y={52.5} width={7.32} height={1.6} />
        </g>
        <circle cx={34} cy={41.5} r={0.4} className="fill-muted-foreground/60" />
        {children}
        {points.map((p) => {
          const { cx, cy } = toSvg(p.x, p.y);
          return (
            <g key={p.key}>
              <circle cx={cx} cy={cy} r={p.label ? 1.8 : 1.1} strokeWidth={0.3} className={TONE[p.tone]} />
              {p.label && <text x={cx} y={cy + 0.7} textAnchor="middle" fontSize={1.9} fontWeight={700} className="fill-background">{p.label}</text>}
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">{title}</figcaption>
    </figure>
  );
}

export function chainPath(steps: { x: number | null; y: number | null }[]) {
  const pts = steps.filter((s) => s.x != null && s.y != null).map((s) => {
    const x = s.x! > 50 ? 100 - s.x! : s.x!;
    const y = s.x! > 50 ? 100 - s.y! : s.y!;
    return toSvg(x, y);
  });
  return pts.map((p, i) => `${i ? "L" : "M"} ${p.cx} ${p.cy}`).join(" ");
}
