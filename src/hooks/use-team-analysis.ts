import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTeamAnalysis } from "@/lib/team-analysis.functions";
import type { TeamAnalysisSection } from "@/lib/team-analysis-contract";
import type { TeamSectionResult } from "@/lib/team-analysis-compute";
import type { TeamStatisticFilters } from "@/lib/team-statistics";

export function useTeamAnalysis<K extends TeamAnalysisSection>(section: K, filters: TeamStatisticFilters) {
  const read = useServerFn(getTeamAnalysis);
  return useQuery({
    queryKey: ["team-analysis", section, filters],
    queryFn: async () => await read({ data: { section, filters } }) as TeamSectionResult<K>,
    staleTime: 30_000,
  });
}