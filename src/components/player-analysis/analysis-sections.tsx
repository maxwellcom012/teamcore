// Detailed statistics sections for the Player Analysis page.
//
// Organizes metrics into the fixed section order required by the spec:
// Participation, Passing & Creation, Attacking, Defensive, Duels,
// Ball Security, Other. Raw values in the table; the radar is elsewhere.

import { ArrowUpRight } from "lucide-react";

import type {
  MetricDrilldown,
  MetricSection,
  MetricValue,
  PlayerAnalysis,
} from "@/lib/player-analysis";
import { METRIC_DRILLDOWN } from "@/lib/player-analysis";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { displayText, reliabilityHint, type DisplayMode, fmt } from "./metric-format";

export const SECTION_ORDER: Array<{ key: MetricSection; label: string }> = [
  { key: "participation", label: "Participation" },
  { key: "passing", label: "Passing & Creation" },
  { key: "attacking", label: "Attacking" },
  { key: "defensive", label: "Defensive" },
  { key: "duels", label: "Duels" },
  { key: "security", label: "Ball Security" },
  { key: "other", label: "Other" },
];

/** Sections of metrics present in one player's computed set. */
export function playerSections(
  player: PlayerAnalysis,
): Array<{ key: MetricSection; label: string; values: MetricValue[] }> {
  const out: Array<{ key: MetricSection; label: string; values: MetricValue[] }> = [];
  for (const sec of SECTION_ORDER) {
    const values = Object.values(player.metrics).filter((m) => m.section === sec.key);
    if (values.length > 0) out.push({ ...sec, values });
  }
  return out;
}

/**
 * Key stats strip: template key-stats rendered as a compact list. A metric that
 * has an event map behind it becomes a drill-down button (statistic → spatial
 * pattern → event → video clip).
 */
export function KeyStats({
  player,
  metricIds,
  mode,
  onOpenMap,
}: {
  player: PlayerAnalysis;
  metricIds: string[];
  mode: DisplayMode;
  onOpenMap?: (d: MetricDrilldown) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {metricIds.map((id) => {
        const m = player.metrics[id];
        if (!m) return null;
        const drilldown = onOpenMap ? METRIC_DRILLDOWN[id] : undefined;
        const body = (
          <>
            <p className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              {m.label}
              {drilldown && <ArrowUpRight className="h-2.5 w-2.5 opacity-60" />}
            </p>
            <p
              className="text-lg font-semibold tabular-nums leading-tight"
              title={reliabilityHint(m)}
            >
              {displayText(m, mode)}
            </p>
            {m.kind === "count" && mode === "per90" && (
              <p className="text-[10px] text-muted-foreground tabular-nums">
                {fmt(m.raw, 0)} total
              </p>
            )}
          </>
        );

        return drilldown ? (
          <button
            key={id}
            type="button"
            onClick={() => onOpenMap!(drilldown)}
            title={`${m.label} — view events on the pitch`}
            className={cn(
              "rounded-md border bg-muted/30 px-3 py-2 text-left transition-colors",
              "hover:border-primary/60 hover:bg-muted/60",
            )}
          >
            {body}
          </button>
        ) : (
          <div key={id} className="rounded-md border bg-muted/30 px-3 py-2">
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** One section table for a single player (Metric | value | per 90). */
export function PlayerSectionTable({
  label,
  values,
  mode,
}: {
  label: string;
  values: MetricValue[];
  mode: DisplayMode;
}) {
  return (
    <div className="rounded-md border">
      <p className="border-b bg-muted/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <Table>
        <TableBody>
          {values.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="py-1.5 text-xs">{m.label}</TableCell>
              <TableCell
                className="py-1.5 text-right text-xs font-medium tabular-nums"
                title={reliabilityHint(m)}
              >
                {displayText(m, mode)}
              </TableCell>
              {m.kind === "count" && (
                <TableCell className="w-[70px] py-1.5 text-right text-[10px] text-muted-foreground tabular-nums">
                  {mode === "per90" ? `${fmt(m.raw, 0)} total` : m.per90 != null ? `${fmt(m.per90, 2)} /90` : "—"}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Comparison table: metric rows, player columns, difference vs best. */
export function ComparisonSectionTable({
  label,
  metricIds,
  players,
  mode,
}: {
  label: string;
  metricIds: string[];
  players: PlayerAnalysis[];
  mode: DisplayMode;
}) {
  if (metricIds.length === 0 || players.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-md border">
      <p className="border-b bg-muted/40 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[140px] text-xs">Metric</TableHead>
            {players.map((p) => (
              <TableHead key={p.playerId} className="min-w-[110px] text-right text-xs">
                {p.name}
              </TableHead>
            ))}
            {players.length === 2 && (
              <TableHead className="w-[90px] text-right text-xs">Diff</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {metricIds.map((id) => {
            const cells = players.map((p) => p.metrics[id]);
            const first = cells[0];
            if (!first) return null;

            // Difference vs the leading value (higher is better except for
            // turnover-lost style metrics, which stay simple for now).
            // Percentages whose family is unreliably tagged never win a
            // comparison — their value is hidden, so it cannot lead.
            const values = cells.map((m) =>
              m && m.reliability !== "unreliable" ? numericForDiff(m, mode) : null,
            );
            const nums = values.filter((v): v is number => v != null);
            const best = nums.length > 0 ? Math.max(...nums) : null;
            const worst = nums.length > 0 ? Math.min(...nums) : null;

            return (
              <TableRow key={id}>
                <TableCell className="py-1.5 text-xs">{first.label}</TableCell>
                {cells.map((m, i) => {
                  const v = values[i];
                  const isBest = v != null && best != null && v === best && best !== worst;
                  return (
                    <TableCell
                      key={players[i]!.playerId}
                      className={`py-1.5 text-right text-xs tabular-nums ${isBest ? "font-semibold text-primary" : ""}`}
                      title={reliabilityHint(m)}
                    >
                      {displayText(m, mode)}
                    </TableCell>
                  );
                })}

                {players.length === 2 && (
                  <TableCell className="py-1.5 text-right text-[10px] text-muted-foreground tabular-nums">
                    {best != null && worst != null && best !== worst
                      ? fmt(best - worst, first.kind === "count" ? 2 : 1)
                      : "—"}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function numericForDiff(m: MetricValue, mode: DisplayMode): number | null {
  if (m.kind === "count") return mode === "per90" ? m.per90 : m.raw;
  return m.raw;
}
