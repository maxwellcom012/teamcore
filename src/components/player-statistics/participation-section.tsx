// Composes the participation-family statistics into one section. Stateless.

import type { PlayerStatisticSet } from "@/lib/player-statistics";
import { StatisticsSection } from "./statistics-section";
import { StatisticsGrid } from "./statistics-grid";

const PARTICIPATION_IDS = [
  "matches_played",
  "starts",
  "substitute_appearances",
  "minutes_played",
  "minutes_per_match",
];

export function ParticipationSection({ stats }: { stats: PlayerStatisticSet }) {
  const results = PARTICIPATION_IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <StatisticsSection title="Participation">
      <StatisticsGrid results={results} />
    </StatisticsSection>
  );
}
