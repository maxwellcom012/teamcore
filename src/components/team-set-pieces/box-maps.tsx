// Penalty-box close-up maps — presentation only. Points arrive already
// classified/oriented by @/lib/team-set-pieces; nothing is mirrored or
// re-derived here except the drawing transform for our own box.

import type { ReactNode } from "react";
import type { DeliveryPoint } from "@/lib/team-set-pieces";
import type { CornerZoneResult, CornerZoneKey } from "@/lib/team-set-pieces/corner-zones";
import { Empty } from "@/components/team-passing/passing-primitives";

const W = 1.5; // pitch unit → svg x scale (matches PitchFrame proportions)
const X0 = 64; // left edge of the close-up in pitch units

const ZONE_COLOR: Record<CornerZoneKey, string> = {
  near_post: "#38bdf8",
  six_yard: "#f43f5e",
  far_post: "#a78bfa",
  penalty_spot: "#f59e0b",
  edge_of_box: "#22c55e",
  short: "#94a3b8",
  other: "#64748b",
};

/** Attacking-end close-up (goal on the right). */
function BoxFrame({ children, caption }: { children: ReactNode; caption: string }) {
  const sx = (x: number) => (x - X0) * W;
  return (
    <div className="mx-auto flex h-72 w-full max-w-md items-center justify-center overflow-hidden rounded-lg bg-[var(--pitch-surface)] text-[var(--pitch-foreground)] sm:h-80">
      <svg
        viewBox={`-2 -6 ${(100 - X0) * W + 6} 110`}
        className="h-full w-full"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={caption}
      >
        <text x={0} y={-1.5} fontSize={2.4} fill="currentColor" opacity={0.65}>
          {caption}
        </text>
        <g fill="none" stroke="currentColor" strokeWidth={0.4} opacity={0.75}>
          <rect x={0} y={0} width={(100 - X0) * W} height={100} />
          <rect x={sx(83)} y={21.1} width={sx(100) - sx(83)} height={57.8} />
          <rect x={sx(94.5)} y={36.8} width={sx(100) - sx(94.5)} height={26.4} />
          <circle cx={sx(88.5)} cy={50} r={0.6} fill="currentColor" />
          <path d={`M ${sx(83)} 40 A 13 13 0 0 0 ${sx(83)} 60`} />
        </g>
        <rect x={sx(100)} y={44.3} width={2.4} height={11.4} fill="currentColor" opacity={0.9} />
        {children}
      </svg>
    </div>
  );
}

const sx = (x: number) => (x - X0) * W;

export function CornerZonesMap({
  data,
  defending,
}: {
  data: CornerZoneResult;
  defending: boolean;
}) {
  const max = Math.max(1, ...data.rows.map((r) => r.count));
  if (data.classified.length === 0)
    return <Empty>No corner in this scope carries a tagged delivery target.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <BoxFrame caption={defending ? "Our box (drawn goal on the right)" : "Opponent box"}>
        {data.classified
          .filter((c) => c.x >= X0)
          .map((c) => (
            <circle
              key={c.id}
              cx={sx(c.x)}
              cy={c.y}
              r={1.1}
              fill={ZONE_COLOR[c.zone]}
              fillOpacity={c.won === false ? 0.25 : 0.8}
              stroke={ZONE_COLOR[c.zone]}
              strokeWidth={0.35}
            />
          ))}
      </BoxFrame>
      <div className="flex flex-col gap-1.5">
        {data.rows
          .filter((r) => r.count > 0)
          .map((r) => (
            <div key={r.key} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: ZONE_COLOR[r.key] }}
                  />
                  {r.label}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {r.count} · {r.share == null ? "—" : `${r.share.toFixed(0)}%`}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${(r.count / max) * 100}%`, backgroundColor: ZONE_COLOR[r.key] }}
                />
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {defending ? "Dealt with" : "Won"} {r.won} · {defending ? "Lost" : "Lost"} {r.lost}
              </div>
            </div>
          ))}
        <div className="mt-2 text-[11px] text-muted-foreground">
          Faded dots: result tagged as lost. {data.noTarget > 0 ? `${data.noTarget} corners have no delivery target tagged and are not placed.` : ""}
        </div>
      </div>
    </div>
  );
}

const CLAIM = "#38bdf8";
const PUNCH = "#f472b6";
const SWEEP = "#a78bfa";

/** Our keeper's aerial and sweeping work, drawn in our own box (mirrored to the right). */
export function AerialDominanceMap({
  aerial,
  sweeper,
}: {
  aerial: readonly (DeliveryPoint & { kind: "claim" | "punch" })[];
  sweeper: readonly DeliveryPoint[];
}) {
  if (aerial.length === 0 && sweeper.length === 0)
    return <Empty>No claim, punch or sweeper action carries a tagged location.</Empty>;
  const m = (x: number) => 100 - x;
  const my = (y: number) => 100 - y;
  return (
    <div>
      <BoxFrame caption="Our box — goal drawn on the right">
        {sweeper
          .filter((p) => m(p.x) >= X0)
          .map((p) => (
            <rect
              key={p.id}
              x={sx(m(p.x)) - 1.3}
              y={my(p.y) - 1.3}
              width={2.6}
              height={2.6}
              transform={`rotate(45 ${sx(m(p.x))} ${my(p.y)})`}
              fill={SWEEP}
              fillOpacity={0.75}
            />
          ))}
        {aerial
          .filter((p) => m(p.x) >= X0)
          .map((p) => (
            <circle
              key={p.id}
              cx={sx(m(p.x))}
              cy={my(p.y)}
              r={1.1}
              fill={p.kind === "claim" ? CLAIM : "none"}
              fillOpacity={0.75}
              stroke={p.kind === "claim" ? CLAIM : PUNCH}
              strokeWidth={p.kind === "claim" ? 0.3 : 0.6}
            />
          ))}
      </BoxFrame>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: CLAIM }} /> Claim (held)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full border-2" style={{ borderColor: PUNCH }} /> Punch
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rotate-45" style={{ backgroundColor: SWEEP }} /> Sweeper action
        </span>
      </div>
    </div>
  );
}
