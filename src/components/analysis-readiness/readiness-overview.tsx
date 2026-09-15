// Team-level Analysis Readiness, with a per-match breakdown.

import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { getReadinessOverview } from "@/lib/analysis-readiness.functions";
import { readinessBand } from "@/lib/analysis-readiness";
import { ConfidenceBadge, ReadinessPanel } from "./readiness-panel";

const BAND_CLASS = {
  ready: "text-emerald-400",
  usable: "text-amber-400",
  incomplete: "text-destructive",
} as const;

export function ReadinessOverviewSection() {
  const fetchOverview = useServerFn(getReadinessOverview);
  const { data, isLoading, error } = useQuery({
    queryKey: ["analysis-readiness", "overview"],
    queryFn: () => fetchOverview({}),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error)
    return (
      <Card>
        <CardContent className="py-6 text-sm text-muted-foreground">
          Readiness could not be loaded: {(error as Error).message}
        </CardContent>
      </Card>
    );
  if (!data) return null;

  return (
    <div className="space-y-4">
      <ReadinessPanel
        score={data.team}
        title="Analysis Readiness — Team"
        description="How complete the tagged dataset is across every match. This is what limits how far the team analysis can be trusted."
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="font-display text-base">Readiness by match</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.matches.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tagged matches yet.</p>
          ) : (
            data.matches.map((m) => {
              const band = readinessBand(m.overallPct);
              return (
                <div
                  key={m.matchId}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border bg-card/60 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{m.label}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {m.events} events
                    {m.kickoffAt ? ` · ${new Date(m.kickoffAt).toLocaleDateString()}` : ""}
                  </span>
                  <Progress
                    value={m.overallPct ?? 0}
                    className="h-1.5 w-full max-w-[180px] sm:w-40"
                  />
                  <span className={`font-mono text-sm ${BAND_CLASS[band]}`}>
                    {m.overallPct == null ? "n/a" : `${Math.round(m.overallPct)}%`}
                  </span>
                  <ConfidenceBadge level={m.confidence} />
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
