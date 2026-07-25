import type { TeamStatisticSet } from "@/lib/team-statistics";
import { TeamStatisticsSection } from "./team-statistics-section";
import { TeamStatisticsGrid } from "./team-statistics-grid";

const IDS = ["matches", "wins", "draws", "losses", "win_percentage"];

export function ParticipationSection({ stats }: { stats: TeamStatisticSet }) {
  const results = IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <TeamStatisticsSection title="Participation">
      <TeamStatisticsGrid results={results} />
    </TeamStatisticsSection>
  );
}
