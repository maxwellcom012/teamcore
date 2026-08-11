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
    <div className={cn("min-w-0", className)}>
      <p className="mb-3 text-[11px] leading-relaxed text-muted-foreground">
        Read each row separately. Example: <strong className="font-medium text-foreground">Passes — 38 total, 30 successful, 79% success rate.</strong>{" "}
        <strong className="font-medium text-foreground">Total</strong> = how many
        times the player did the action ·{" "}
        <strong className="font-medium text-foreground">Successful</strong> = how many
        ended positively ·{" "}
        <strong className="font-medium text-foreground">Success rate</strong> = successful ÷
        attempted · “—” = outcome not tracked for this action ·{" "}
        <span className="whitespace-nowrap">* fewer than 3 attempts, indicative only</span>
      </p>
      <div
        className={cn("grid gap-4", columns === 2 ? "sm:grid-cols-2" : "grid-cols-1")}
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
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  <th className="pb-1 text-left font-medium">Action</th>
                  <th className="w-[72px] border-l border-border/50 px-2 pb-1 text-center font-medium">Total</th>
                  <th className="w-[72px] border-l border-border/50 px-2 pb-1 text-center font-medium">Successful</th>
                  <th className="w-[76px] border-l border-border/50 px-2 pb-1 text-center font-medium">Success rate</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => {
                  const pct = successPct(r);
                  const tracked = r.successful != null;
                  const low = tracked && r.attempted < 3;
                  return (
                    <tr key={r.id} className="border-t border-border/50">
                      <td className="py-1.5 pr-2 text-muted-foreground">{r.label}</td>
                      <td className="border-l border-border/50 px-2 py-1.5 text-center font-semibold tabular-nums">
                        {r.attempted}
                      </td>
                      <td className="border-l border-border/50 px-2 py-1.5 text-center tabular-nums">
                        {tracked ? (
                          r.successful
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </td>
                      <td
                        className={cn(
                          "border-l border-border/50 px-2 py-1.5 text-center text-xs font-medium tabular-nums",
                          low && "font-normal text-muted-foreground",
                        )}
                      >
                        {tracked && pct ? (
                          <>
                            {pct}
                            {low ? "*" : ""}
                          </>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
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
    </div>
  );
}

