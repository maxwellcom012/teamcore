import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/common/page-header";
import { StatisticsNav } from "@/components/matches/statistics-nav";
import { TeamStatisticsDashboard } from "@/components/team-statistics";

export const Route = createFileRoute("/_authenticated/matches/statistics/team")({
  component: TeamStatisticsRoute,
  head: () => ({
    meta: [
      { title: "Team Statistics — SHABANA FC" },
      {
        name: "description",
        content:
          "Team performance across seasons, competitions, venues, and date ranges — results, scoring, possession, attacking, defensive, and discipline metrics.",
      },
      { property: "og:title", content: "Team Statistics — SHABANA FC" },
      {
        property: "og:description",
        content:
          "Team performance dashboard with headline cards and per-category tables driven by the shared Team Statistics Engine.",
      },
    ],
  }),
});

function TeamStatisticsRoute() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Team Statistics"
        description="Full team performance dashboard. All filters instantly refresh statistics via the shared Team Statistics Engine."
      />
      <StatisticsNav active="team" />
      <TeamStatisticsDashboard />
    </div>
  );
}
