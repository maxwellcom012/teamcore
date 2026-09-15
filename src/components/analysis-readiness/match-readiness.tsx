// Match-level Analysis Readiness, shown above a match's analysis.

import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skeleton } from "@/components/ui/skeleton";
import { getMatchReadiness } from "@/lib/analysis-readiness.functions";
import { ReadinessPanel } from "./readiness-panel";

export function MatchReadinessPanel({ matchId }: { matchId: string }) {
  const fetchReadiness = useServerFn(getMatchReadiness);
  const { data, isLoading } = useQuery({
    queryKey: ["analysis-readiness", "match", matchId],
    queryFn: () => fetchReadiness({ data: { matchId } }),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (!data) return null;

  return (
    <ReadinessPanel
      score={data}
      title="Analysis Readiness — This Match"
      description="What the tagging of this match contains. Anything missing here limits the metrics below."
    />
  );
}
