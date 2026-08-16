import type { TeamStatisticSet } from "@/lib/team-statistics";
import { TeamStatisticsSection } from "./team-statistics-section";
import { TeamStatisticsGrid } from "./team-statistics-grid";

const IDS = [
  "total_passes",
  "successful_passes",
  "pass_accuracy",
  "shots",
  "shots_on_target",
];

export function ActionsSection({ stats }: { stats: TeamStatisticSet }) {
  const results = IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <TeamStatisticsSection title="Actions">
      <TeamStatisticsGrid results={results} />
    </TeamStatisticsSection>
  );
}
