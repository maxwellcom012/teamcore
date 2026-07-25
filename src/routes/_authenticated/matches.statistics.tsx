import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { StatisticsNav } from "@/components/matches/statistics-nav";
import { StatisticsPage } from "@/components/match-statistics";

export const Route = createFileRoute("/_authenticated/matches/statistics")({
  component: MatchStatisticsRoute,
  head: () => ({
    meta: [
      { title: "Match Statistics — SHABANA FC" },
      {
        name: "description",
        content:
          "Historical team and player statistics across seasons, competitions, venues, and date ranges.",
      },
      { property: "og:title", content: "Match Statistics — SHABANA FC" },
      {
        property: "og:description",
        content: "Central place to browse historical team and player match statistics.",
      },
    ],
  }),
});

function MatchStatisticsRoute() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Match Analysis"
        title="Statistics"
        description="Historical team and player statistics across matches."
      />
      <StatisticsNav active="overview" />
      <StatisticsPage />
    </div>
  );
}
