import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamStatisticsTab } from "@/components/team-statistics";

export const Route = createFileRoute("/_authenticated/team/")({
  component: TeamStatistics,
  head: () => ({
    meta: [
      { title: "Team Statistics — SHABANA FC" },
      {
        name: "description",
        content:
          "Team-level statistics across matches: participation, scoring, discipline, and actions.",
      },
      { property: "og:title", content: "Team Statistics — SHABANA FC" },
      {
        property: "og:description",
        content: "Team statistics with season, competition, and venue filters.",
      },
    ],
  }),
});

function TeamStatistics() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad"
        title="Team Statistics"
        description="Aggregated team statistics across seasons and competitions."
      />
      <TeamNav />
      <TeamStatisticsTab />
    </div>
  );
}
