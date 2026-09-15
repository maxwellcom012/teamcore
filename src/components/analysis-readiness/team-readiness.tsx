// Team-level Analysis Readiness summary, shown at the top of Team Analysis.
// The full per-match breakdown lives on the Data Quality page.

import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skeleton } from "@/components/ui/skeleton";
import { getReadinessOverview } from "@/lib/analysis-readiness.functions";
import { ReadinessPanel } from "./readiness-panel";

export function TeamReadinessPanel() {
  const fetchOverview = useServerFn(getReadinessOverview);
  const { data, isLoading } = useQuery({
    queryKey: ["analysis-readiness", "overview"],
    queryFn: () => fetchOverview({}),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (!data) return null;

  return (
    <ReadinessPanel
      score={data.team}
      title="Analysis Readiness — Team"
      description="How complete the tagged dataset is across every match. This is the ceiling on how far the numbers below can be trusted."
    />
  );
}
