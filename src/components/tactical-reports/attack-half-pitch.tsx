// Attacking half (opponent goal at the top). Presentation only: shots arrive
// oriented (our attack +x, y < 50 = left) with canonical result and xG.
import type { ReactNode } from "react";
import { ShotGlyph, type ShotGlyphOutcome } from "@/components/analysis/shot-glyph";

export interface AttackShot { id: string; x: number; y: number; xg: number | null; outcome: ShotGlyphOutcome; label?: string }
export const attackSvg = (x: number, y: number) => ({ cx: (y / 100) * 68, cy: ((100 - Math.max(x, 50)) / 50) * 52.5 });

export function AttackHalfPitch({ title, shots = [], children }: { title: string; shots?: AttackShot[]; children?: ReactNode }) {
  return (
    <figure className="w-full max-w-[420px] mx-auto">
      <svg viewBox="-2 -3 72 57.5" role="img" aria-label={title} className="w-full h-auto rounded-md bg-analysis-pitch">
        <g fill="none" stroke="var(--map-neutral)" strokeOpacity={0.45} strokeWidth={0.3}>
          <rect x={0} y={0} width={68} height={52.5} />
          <rect x={13.84} y={0} width={40.32} height={16.5} />
          <rect x={24.84} y={0} width={18.32} height={5.5} />
          <path d="M 25.7 16.5 A 9.15 9.15 0 0 0 42.3 16.5" />
          <path d="M 24.85 52.5 A 9.15 9.15 0 0 1 43.15 52.5" />
          <rect x={30.34} y={-1.6} width={7.32} height={1.6} />
        </g>
        <circle cx={34} cy={11} r={0.4} fill="var(--map-neutral)" fillOpacity={0.6} />
        {children}
        {shots.map((s) => {
          const { cx, cy } = attackSvg(s.x, s.y);
          return <ShotGlyph key={s.id} x={cx} y={cy} radius={1 + Math.sqrt(Math.max(0, s.xg ?? 0.03)) * 2.6} outcome={s.outcome} label={s.label} />;
        })}
      </svg>
      <figcaption className="sr-only">{title}</figcaption>
    </figure>
  );
}

export function ShotLegend() {
  const items: [ShotGlyphOutcome, string][] = [["goal", "Goal"], ["on_target", "On target"], ["off_target", "Off target"], ["blocked", "Blocked"], ["unknown", "Result not tagged"]];
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {items.map(([o, l]) => (
        <span key={o} className="inline-flex items-center gap-1">
          <svg viewBox="-3 -3 6 6" className="h-4 w-4 rounded-sm bg-analysis-pitch"><ShotGlyph x={0} y={0} radius={1.6} outcome={o} /></svg>{l}
        </span>
      ))}
      <span>Size = xG</span>
    </div>
  );
}
