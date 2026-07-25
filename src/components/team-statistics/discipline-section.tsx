import type { TeamStatisticSet } from "@/lib/team-statistics";
import { TeamStatisticsSection } from "./team-statistics-section";
import { TeamStatisticsGrid } from "./team-statistics-grid";

const IDS = ["yellow_cards", "red_cards"];

export function DisciplineSection({ stats }: { stats: TeamStatisticSet }) {
  const results = IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <TeamStatisticsSection title="Discipline">
      <TeamStatisticsGrid results={results} />
    </TeamStatisticsSection>
  );
}
