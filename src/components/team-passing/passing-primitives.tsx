// Small presentation pieces shared by the team passing views. No analytics
// here — every number arrives already computed by @/lib/team-passing.

import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MapPitch } from "@/components/matches/maps/map-engine/map-pitch";

/** Pitch drawing space (matches every other visualization in the app). */
export const PITCH_W = 150;
export const PITCH_H = 100;
/** Normalized 0-100 coordinates → pitch space. */
export const px = (x: number) => (x / 100) * PITCH_W;
export const py = (y: number) => y;

export function fmt(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return digits > 0 ? v.toFixed(digits) : Math.round(v).toString();
}

export function pct(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? "—" : `${Math.round(v)}%`;
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-0.5 text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

/** Section wrapper with an explicit note on what the numbers are. */
export function Panel({
  title,
  source,
  note,
  children,
  className,
}: {
  title: string;
  /** Tagged = as recorded. Derived = computed at read time. */
  source?: "tagged" | "derived";
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          {source ? (
            <Badge variant={source === "tagged" ? "secondary" : "outline"}>
              {source === "tagged" ? "Tagged data" : "Derived"}
            </Badge>
          ) : null}
        </div>
        {note ? <p className="text-[11px] text-muted-foreground">{note}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-6 text-center text-sm text-muted-foreground">{children}</div>;
}

/** A pitch canvas with our attacking direction marked. */
export function PitchFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <svg
        viewBox={`-4 -8 ${PITCH_W + 8} ${PITCH_H + 12}`}
        className="block h-auto max-h-[22rem] w-full rounded-lg bg-[var(--pitch-surface)] text-[var(--pitch-foreground)]"
        role="img"
      >
        <text x={0} y={-2} fontSize={3.4} fill="currentColor" opacity={0.65}>
          We attack →
        </text>
        <MapPitch opacity={0.85} />
        {children}
      </svg>
    </div>
  );
}

/** Horizontal bars for a simple breakdown. */
export function Bars({
  rows,
}: {
  rows: { key: string; label: string; count: number; hint?: string }[];
}) {
  if (rows.length === 0) return <Empty>Nothing tagged yet.</Empty>;
  const max = Math.max(...rows.map((r) => r.count), 1);
  const total = rows.reduce((a, r) => a + r.count, 0);
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-xs">{r.label}</span>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {r.hint ?? (total > 0 ? `${Math.round((r.count / total) * 100)}%` : "—")}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary/70"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
            </div>
          </div>
          <span className="w-10 text-right text-xs tabular-nums">{r.count}</span>
        </div>
      ))}
    </div>
  );
}
