// Full horizontal pitch, our team attacking right. Presentation only:
// lines/points arrive oriented (0–100 both axes, y < 50 = left = top).
import type { ReactNode } from "react";

const sx = (x: number) => (x / 100) * 105;
const sy = (y: number) => (y / 100) * 68;
export interface PitchLine { id: string; x1: number; y1: number; x2: number; y2: number; tone: "primary" | "accent" | "muted" | "danger" }
export interface PitchDot { id: string; x: number; y: number; tone: "primary" | "danger" | "muted" }

const STROKE = { primary: "stroke-primary", accent: "stroke-accent-foreground", muted: "stroke-muted-foreground", danger: "stroke-destructive" };
const FILL = { primary: "fill-primary", danger: "fill-destructive", muted: "fill-muted-foreground" };

export function FullPitch({ title, lines = [], dots = [], children, thirds }: { title: string; lines?: PitchLine[]; dots?: PitchDot[]; children?: ReactNode; thirds?: boolean }) {
  return (
    <figure className="w-full max-w-[560px] mx-auto">
      <svg viewBox="-2 -2 109 72" role="img" aria-label={title} className="w-full h-auto rounded-md bg-muted">
        <defs>
          <marker id="fp-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0 L6 3 L0 6 z" className="fill-foreground/70" /></marker>
        </defs>
        <g className="fill-none stroke-muted-foreground/60" strokeWidth={0.3}>
          <rect x={0} y={0} width={105} height={68} />
          <line x1={52.5} y1={0} x2={52.5} y2={68} />
          <circle cx={52.5} cy={34} r={9.15} />
          <rect x={0} y={13.84} width={16.5} height={40.32} />
          <rect x={88.5} y={13.84} width={16.5} height={40.32} />
          <rect x={0} y={24.84} width={5.5} height={18.32} />
          <rect x={99.5} y={24.84} width={5.5} height={18.32} />
        </g>
        {thirds && (
          <g className="stroke-muted-foreground/40" strokeWidth={0.25} strokeDasharray="1 1">
            <line x1={35} y1={0} x2={35} y2={68} /><line x1={70} y1={0} x2={70} y2={68} />
            <line x1={0} y1={22.67} x2={105} y2={22.67} /><line x1={0} y1={45.33} x2={105} y2={45.33} />
          </g>
        )}
        {children}
        {lines.map((l) => (
          <line key={l.id} x1={sx(l.x1)} y1={sy(l.y1)} x2={sx(l.x2)} y2={sy(l.y2)} strokeWidth={0.4} strokeOpacity={0.75} className={STROKE[l.tone]} markerEnd="url(#fp-arrow)" />
        ))}
        {dots.map((d) => <circle key={d.id} cx={sx(d.x)} cy={sy(d.y)} r={1} strokeWidth={0.25} className={`${FILL[d.tone]} stroke-background`} />)}
        <text x={103} y={70.5} fontSize={2} textAnchor="end" className="fill-muted-foreground">Attacking →</text>
      </svg>
      <figcaption className="sr-only">{title}</figcaption>
    </figure>
  );
}
export const pitchX = sx;
export const pitchY = sy;
