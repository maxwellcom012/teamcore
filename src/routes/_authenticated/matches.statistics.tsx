import { createFileRoute, Link } from "@tanstack/react-router";
import { GitCompare } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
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
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/players/compare">
              <GitCompare className="mr-1.5 h-4 w-4" /> Compare Players
            </Link>
          </Button>
        }
      />
      <StatisticsNav active="overview" />
      <StatisticsPage />
    </div>
  );
}
