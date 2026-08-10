// Numbers panel for one player in one match: grouped tables where every row
// reads `attempted · successful · %`. Pure presentation over the counts model.

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  playerStatGroups,
  successPct,
  type PlayerMetricValue,
} from "@/lib/match-player-stats";

export function PlayerStatTables({
  counts,
  className,
  columns = 2,
}: {
  counts: Record<string, PlayerMetricValue>;
  className?: string;
  columns?: 1 | 2;
}) {
  const groups = playerStatGroups(counts);

  if (groups.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        No tagged actions for this player in the current filter.
      </p>
    );
  }

  return (
    <div
      className={cn(
        "grid gap-4",
        columns === 2 ? "sm:grid-cols-2" : "grid-cols-1",
        className,
      )}
    >
      {groups.map((g) => (
        <div key={g.id} className="min-w-0 rounded-xl border bg-card/60 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {g.title}
            </h4>
            <Badge variant="outline" className="tabular-nums text-[10px]">
              {g.rows.reduce((n, r) => n + r.attempted, 0)}
            </Badge>
          </div>
          <table className="w-full text-sm">
            <tbody>
              {g.rows.map((r) => {
                const pct = successPct(r);
                return (
                  <tr key={r.id} className="border-t border-border/50 first:border-t-0">
                    <td className="py-1.5 pr-2 text-muted-foreground">{r.label}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">
                      {r.attempted}
                    </td>
                    <td className="w-24 py-1.5 pl-2 text-right text-xs tabular-nums text-muted-foreground">
                      {r.successful != null ? (
                        <>
                          {r.successful} ok{pct ? ` · ${pct}` : ""}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
