import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { getMyAnalysis } from "@/lib/my-analysis.functions";
import { recentPlayerSummary } from "@/lib/player-analysis/recent-summary";
import { Button } from "@/components/ui/button";
import { LoadingRows } from "@/components/common/loading-state";

export function RecentStatsSummary() {
  const fetchMine = useServerFn(getMyAnalysis);
  const q = useQuery({ queryKey: ["my-analysis"], queryFn: () => fetchMine(), staleTime: 60_000 });
  const summary = useMemo(() => q.data ? recentPlayerSummary(q.data.dataset, q.data.playerId) : null, [q.data]);
  return (
    <section className="min-w-0 space-y-4 border-y py-5" aria-label="Recent personal statistics">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">My recent stats</h2>
          {summary && <p className="text-sm text-muted-foreground">vs {summary.match.opponent_name ?? "Opponent not recorded"} · {summary.match.kickoff_at.slice(0, 10)}</p>}
        </div>
        <Button asChild variant="secondary" size="sm"><Link to="/my-stats">View all stats &amp; videos <ArrowUpRight className="size-4" /></Link></Button>
      </div>
      {q.isPending ? <LoadingRows rows={2} /> : q.error ? (
        <div className="flex items-center gap-3 text-sm"><p>Recent stats could not be loaded.</p><Button variant="outline" size="sm" onClick={() => void q.refetch()}>Retry</Button></div>
      ) : !summary ? <p className="text-sm text-muted-foreground">No personal match statistics recorded yet.</p> : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[{ label: "Minutes", value: summary.player.minutes }, ...["goals", "assists", "shots"].map((id) => ({ label: summary.player.metrics[id]?.label ?? id, value: summary.player.metrics[id]?.raw }))].map((m) => (
            <div key={m.label} className="border-l pl-4"><p className="font-display text-3xl font-semibold tabular-nums">{m.value ?? "—"}</p><p className="text-sm text-muted-foreground">{m.label}</p></div>
          ))}
        </div>
      )}
    </section>
  );
}