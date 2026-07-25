import { createFileRoute } from "@tanstack/react-router";

import { PageHeader } from "@/components/common/page-header";
import { TeamNav } from "@/components/team-profile";
import { TeamRankingView } from "@/components/team-ranking";

export const Route = createFileRoute("/_authenticated/team/rankings")({
  component: TeamRankingsPage,
  head: () => ({
    meta: [
      { title: "Team Rankings — SHABANA FC" },
      {
        name: "description",
        content:
          "Rank teams across seasons and competitions on every registered team statistic. Sort raw or per-match values, customize columns, and open a full comparison in one click.",
      },
      { property: "og:title", content: "Team Rankings — SHABANA FC" },
      {
        property: "og:description",
        content:
          "League-style ranking view powered by the shared Team Statistics Engine. Multi-select rows to launch Team Comparison.",
      },
    ],
  }),
});

function TeamRankingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Team"
        title="Team Rankings"
        description="Rank teams by any registered statistic. Filters recompute statistics via the shared engine; sorting and column changes are presentation-only."
      />
      <TeamNav />
      <TeamRankingView />
    </div>
  );
}
