// Compact xG block for the Attacking area of Player Analysis.
//
// Presentation only: every number comes from lib/analytics/xg (the Team Core
// baseline location-based xG model). No xG value is ever hard-coded here, and
// xG is shown ALONGSIDE goals and shots, never instead of them.

import { useMemo } from "react";

import type { AnalysisEvent } from "@/lib/player-analysis";
import { summariseXG, type XgEvent } from "@/lib/analytics/xg";

const fmt2 = (v: number | null | undefined) =>
  v == null ? "—" : v.toFixed(2);
const signed2 = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;

export function XgBlock({
  events,
  minutes,
}: {
  events: AnalysisEvent[];
  minutes: number;
}) {
  const summary = useMemo(
    () => summariseXG(events as unknown as XgEvent[], minutes),
    [events, minutes],
  );

  const rows: Array<[string, string]> = [
    ["Goals", String(summary.goals)],
    ["xG", fmt2(summary.totalXg)],
    ["Penalty xG", fmt2(summary.penaltyXg)],
    ["Open-play xG (npxG)", fmt2(summary.nonPenaltyXg)],
    ["npxG / 90", fmt2(summary.nonPenaltyXgPer90)],
    ["Goals − xG", signed2(summary.goalsMinusXg)],
    ["xG / Shot", fmt2(summary.xgPerShot)],
  ];

  return (
    <div className="rounded-md border">
      <div className="flex items-baseline justify-between gap-2 border-b px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Expected Goals (xG)
        </p>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {summary.shots} shots · {summary.shotsWithValue} with xG
          {summary.penaltyAttempts > 0
            ? ` · ${summary.penaltyAttempts} penalt${summary.penaltyAttempts === 1 ? "y" : "ies"} (${summary.penaltyGoals} scored)`
            : ""}
        </span>
      </div>
      <dl className="grid grid-cols-2 text-center sm:grid-cols-4 lg:grid-cols-7 sm:divide-x">
        {rows.map(([label, value]) => (
          <div key={label} className="border-b px-1 py-2 last:border-b-0 sm:border-b-0">
            <dt className="text-[10px] text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t px-3 py-1.5 text-[10px] leading-snug text-muted-foreground">
        {summary.modelName} ({summary.modelVersion}).
        {summary.locationOnlyShare != null &&
          ` ${Math.round(summary.locationOnlyShare * 100)}% of valued shots are location-only.`}{" "}
        Goals − xG = Goals minus total xG. Penalties are included in xG at a fixed
        model value and separated out as Penalty xG, so xG = Penalty xG + npxG.
      </p>

    </div>
  );
}
