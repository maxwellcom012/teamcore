import type { TeamStatisticSet } from "@/lib/team-statistics";
import { TeamStatisticsSection } from "./team-statistics-section";
import { TeamStatisticsGrid } from "./team-statistics-grid";

const IDS = ["goals_for", "goals_against", "goal_difference", "clean_sheets"];

export function ScoringSection({ stats }: { stats: TeamStatisticSet }) {
  const results = IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <TeamStatisticsSection title="Scoring">
      <TeamStatisticsGrid results={results} />
    </TeamStatisticsSection>
  );
}
