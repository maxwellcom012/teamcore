// Composes the output-family statistics (goals, assists, cards, own goals).
// Stateless.

import type { PlayerStatisticSet } from "@/lib/player-statistics";
import { StatisticsSection } from "./statistics-section";
import { StatisticsGrid } from "./statistics-grid";

const OUTPUT_IDS = ["goals", "assists", "yellow_cards", "red_cards", "own_goals"];

export function OutputSection({ stats }: { stats: PlayerStatisticSet }) {
  const results = OUTPUT_IDS.map((id) => stats[id]).filter(Boolean);
  return (
    <StatisticsSection title="Output">
      <StatisticsGrid results={results} />
    </StatisticsSection>
  );
}
