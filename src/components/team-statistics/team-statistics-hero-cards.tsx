// Headline cards for the Team Statistics Dashboard. Stateless — the parent
// hands in an already-computed TeamStatisticSet; this component just picks
// the requested statistic ids plus the two derived averages (goals-for and
// goals-against per match, which are just `perMatch` on existing stats).

import type { TeamStatisticSet } from "@/lib/team-statistics";
import { TeamStatisticsCard } from "./team-statistics-card";

interface HeroSpec {
  id: string;
  label?: string; // override the calculator label
  usePerMatch?: boolean; // display perMatch as the primary value
}

const HERO_CARDS: HeroSpec[] = [
  { id: "matches" },
  { id: "wins" },
  { id: "draws" },
  { id: "losses" },
  { id: "win_percentage" },
  { id: "goals_for" },
  { id: "goals_against" },
  { id: "goal_difference" },
  { id: "clean_sheets" },
  { id: "goals_for", label: "Average Goals", usePerMatch: true },
  { id: "goals_against", label: "Average Conceded", usePerMatch: true },
  { id: "total_passes" },
  { id: "successful_passes" },
  { id: "shots" },
  { id: "shots_on_target" },
  { id: "yellow_cards" },
  { id: "red_cards" },
];

export function TeamStatisticsHeroCards({
  stats,
}: {
  stats: TeamStatisticSet;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {HERO_CARDS.map((spec, i) => {
        const r = stats[spec.id];
        if (!r) return null;
        if (spec.usePerMatch) {
          const val = r.perMatch;
          return (
            <TeamStatisticsCard
              key={`${spec.id}-${i}`}
              label={spec.label ?? r.label}
              raw={val == null || !Number.isFinite(val) ? 0 : val}
              perMatch={null}
              unit={r.unit}
            />
          );
        }
        return (
          <TeamStatisticsCard
            key={`${spec.id}-${i}`}
            label={spec.label ?? r.label}
            raw={r.raw}
            perMatch={r.perMatch}
            unit={r.unit}
          />
        );
      })}
    </div>
  );
}
